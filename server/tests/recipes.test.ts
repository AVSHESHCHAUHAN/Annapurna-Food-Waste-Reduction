import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { MemoryDocumentStore } from '../src/services/documents/index.js';
import { MemoryMailer } from '../src/services/email/index.js';
import { startSession } from '../src/services/sessions.js';
import { cleanAnswer, indianDay, parseAsk, type RecipeAsk, type RecipeModel } from '../src/services/recipes/index.js';
import { ANSWER_SCHEMA, buildUserPrompt } from '../src/services/recipes/prompt.js';
import { geminiRecipes } from '../src/services/recipes/gemini.js';
import { recipeConfig } from '../src/config/env.js';
import { claudeRecipes } from '../src/services/recipes/claude.js';
import type { AccountType } from '../src/types/index.js';
import { defaultVerificationStatus } from '../src/utils/accounts.js';

/** Recipe ideas: who may ask, what may be sent, the daily limits, and what comes back. */

const ITEMS = [
  { name: 'Leftover rice', kind: 'leftover', amount: '2 bowls', useBy: '2026-12-02' },
  { name: 'Tomato', kind: 'vegetable' },
];
const ANSWER = {
  recipes: [{ title: 'Tomato rice', minutes: 20, serves: 2, uses: ['Leftover rice', 'Tomato'], also_needed: ['oil'], steps: ['Heat oil.', 'Add rice.'], tip: 'Reheat until steaming hot.' }],
  warnings: [],
};
// 2026-12-01 10:00 in India.
const NOW = new Date('2026-12-01T04:30:00Z');

async function setup(options: { model?: RecipeModel | null; perDay?: number; perDayTotal?: number } = {}) {
  const repos = createMemoryRepositories();
  const asked: RecipeAsk[] = [];
  const fake: RecipeModel = async (ask) => {
    asked.push(ask);
    return cleanAnswer(ANSWER, ask.serves);
  };
  const app = createApp(repos, {
    mailer: new MemoryMailer(),
    documents: new MemoryDocumentStore(),
    photos: new MemoryDocumentStore(),
    authRateLimit: 10_000,
    emailRateLimit: 10_000,
    clock: () => NOW,
    recipeModel: options.model === undefined ? fake : options.model,
    recipeLimits: { perDay: options.perDay ?? 3, perDayTotal: options.perDayTotal ?? 15 },
  });
  async function account(email: string, accountType: AccountType, emailVerified = true) {
    const user = await repos.users.create({
      name: 'Asha',
      email,
      passwordHash: 'x',
      accountType,
      verificationStatus: defaultVerificationStatus(accountType),
      emailVerified,
      language: 'en',
      tokenVersion: 0,
      pushTokens: [],
    });
    const { body } = await startSession({ repos, now: () => new Date() }, user, 'test');
    return `Bearer ${body.token}`;
  }
  const ask = (auth: string, body: Record<string, unknown> = { items: ITEMS }) => request(app).post('/v1/recipes').set('authorization', auth).send(body);
  const status = (auth: string) => request(app).get('/v1/recipes/status').set('authorization', auth);
  return { app, repos, asked, account, ask, status };
}

describe('recipe ideas', () => {
  test('everyone with a confirmed email may ask: buyer, NGO and business', async () => {
    const t = await setup();
    for (const type of ['buyer', 'ngo', 'business'] as const) {
      const res = await t.ask(await t.account(`${type}@example.com`, type));
      assert.equal(res.status, 200, JSON.stringify(res.body));
      assert.equal(res.body.recipes[0].title, 'Tomato rice');
      assert.deepEqual(res.body.recipes[0].alsoNeeded, ['oil']);
      assert.equal(res.body.remaining, 2);
    }
    assert.equal((await request(t.app).post('/v1/recipes').send({ items: ITEMS })).status, 401, 'signed out');
  });

  test('off without a key: status says so and asking answers 503 recipes_off, nothing counted', async () => {
    const t = await setup({ model: null });
    const auth = await t.account('a@example.com', 'buyer');
    assert.deepEqual((await t.status(auth)).body, { enabled: false, limit: 3, remaining: 0 });
    const res = await t.ask(auth);
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'recipes_off');
  });

  test('the daily limit per person: the 4th ask is 429 daily_limit and the model is not called', async () => {
    const t = await setup();
    const auth = await t.account('a@example.com', 'buyer');
    for (let i = 0; i < 3; i++) assert.equal((await t.ask(auth)).status, 200);
    const res = await t.ask(auth);
    assert.equal(res.status, 429);
    assert.equal(res.body.code, 'daily_limit');
    assert.equal(t.asked.length, 3);
    assert.deepEqual((await t.status(auth)).body, { enabled: true, limit: 3, remaining: 0 });
    // Another person still may.
    assert.equal((await t.ask(await t.account('b@example.com', 'buyer'))).status, 200);
  });

  test('parallel asks never get past the limit', async () => {
    const t = await setup();
    const auth = await t.account('a@example.com', 'buyer');
    const results = await Promise.all(Array.from({ length: 8 }, () => t.ask(auth)));
    assert.equal(results.filter((r) => r.status === 200).length, 3);
    assert.equal(t.asked.length, 3);
  });

  test('the server-wide limit: busy_today, and the person is not charged for it', async () => {
    const t = await setup({ perDayTotal: 2 });
    assert.equal((await t.ask(await t.account('a@example.com', 'buyer'))).status, 200);
    assert.equal((await t.ask(await t.account('b@example.com', 'buyer'))).status, 200);
    const c = await t.account('c@example.com', 'buyer');
    const res = await t.ask(c);
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'busy_today');
    assert.equal((await t.status(c)).body.remaining, 3);
  });

  test('a failed answer is given back to both limits', async () => {
    const t = await setup({
      perDayTotal: 1,
      model: async () => {
        throw new Error('provider down');
      },
    });
    const auth = await t.account('a@example.com', 'buyer');
    assert.equal((await t.ask(auth)).status, 500);
    assert.equal((await t.status(auth)).body.remaining, 3);
    assert.equal(await t.repos.usage.used('recipes:all', '2026-12-01'), 0);
  });

  test('the limits count Indian calendar days', () => {
    assert.equal(indianDay(new Date('2026-12-01T18:29:00Z')), '2026-12-01');
    assert.equal(indianDay(new Date('2026-12-01T18:30:00Z')), '2026-12-02');
  });

  test('what may be sent: 1 to 15 items, known kinds, short text, real dates', async () => {
    const t = await setup();
    const auth = await t.account('a@example.com', 'buyer');
    const bad = [
      { items: [] },
      { items: Array.from({ length: 16 }, () => ({ name: 'x', kind: 'fruit' })) },
      { items: [{ name: 'x', kind: 'poison' }] },
      { items: [{ name: '', kind: 'fruit' }] },
      { items: [{ name: 'x'.repeat(61), kind: 'fruit' }] },
      { items: [{ name: 'x', kind: 'fruit', useBy: '2026-02-30' }] },
      { items: [{ name: 'x', kind: 'fruit', useBy: '1999-01-01' }] },
      { items: ITEMS, diet: 'keto' },
      { items: ITEMS, serves: 11 },
      { items: ITEMS, language: 'fr' },
      { items: 'rice' },
    ];
    for (const body of bad) assert.equal((await t.ask(auth, body)).status, 400, JSON.stringify(body));
    assert.equal(t.asked.length, 0, 'nothing reached the model');
    assert.equal((await t.status(auth)).body.remaining, 3, 'and nothing was counted');
  });

  test('defaults: any diet, 2 people, English', () => {
    const ask = parseAsk({ items: [{ name: ' Paneer ', kind: 'dairy', amount: '' }] });
    assert.deepEqual(ask, { items: [{ name: 'Paneer', kind: 'dairy' }], diet: 'any', serves: 2, language: 'en' });
  });

  test('the prompt marks what needs using and what is past its date', () => {
    const prompt = buildUserPrompt(
      {
        items: [
          { name: 'Milk', kind: 'dairy', useBy: '2026-11-30' },
          { name: 'Rice', kind: 'leftover', useBy: '2026-12-01' },
          { name: 'Bread', kind: 'grocery', useBy: '2026-12-02' },
          { name: 'Apple', kind: 'fruit', useBy: '2026-12-05' },
        ],
        diet: 'jain',
        serves: 1,
        language: 'hi',
      },
      '2026-12-01'
    );
    assert.match(prompt, /"Milk" \(dairy\) — date passed/);
    assert.match(prompt, /"Rice" \(leftover\) — use today/);
    assert.match(prompt, /"Bread" \(grocery\) — use by tomorrow/);
    assert.match(prompt, /"Apple" \(fruit\) — use within 4 days/);
    assert.match(prompt, /Diet: jain\. Cooking for: 1 person\./);
    assert.match(prompt, /Language: Hindi/);
  });

  test('a runaway answer is cut down to a fixed shape', () => {
    const answer = cleanAnswer(
      {
        recipes: [
          ...Array.from({ length: 5 }, (_, i) => ({ title: `Dish ${i}`, minutes: 9999, serves: -3, uses: ['a'], also_needed: [], steps: Array.from({ length: 20 }, () => 'step'), tip: 'x'.repeat(1000), extra: 'ignored' })),
        ],
        warnings: ['w'],
        injected: true,
      },
      2
    );
    assert.equal(answer.recipes.length, 3);
    assert.equal(answer.recipes[0]!.minutes, 600);
    assert.equal(answer.recipes[0]!.serves, 1);
    assert.equal(answer.recipes[0]!.steps.length, 8);
    assert.equal(answer.recipes[0]!.tip.length, 300);
    assert.equal('extra' in answer.recipes[0]!, false);
    assert.equal('injected' in answer, false);
    assert.deepEqual(cleanAnswer({ recipes: [{ title: 'No steps', steps: [] }], warnings: 'x' }, 2), { recipes: [], warnings: [] });
  });
});

describe('the call to Claude (no key needed: a fake network answers)', () => {
  const ASK: RecipeAsk = { items: [{ name: 'Rice', kind: 'leftover' }], diet: 'veg', serves: 2, language: 'en' };

  function network(status: number, body: unknown) {
    const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
    const fake = (async (url: string | URL | Request, init?: RequestInit) => {
      sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    return { sent, fake };
  }
  const message = (text: string, stop = 'end_turn') => ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [{ type: 'text', text }],
    stop_reason: stop,
    stop_sequence: null,
    usage: { input_tokens: 900, output_tokens: 1200 },
  });

  test('sends low effort, the fixed answer shape, a fallback on refusal, and the key only in its header', async () => {
    const net = network(200, message(JSON.stringify(ANSWER)));
    const answer = await claudeRecipes({ apiKey: 'test-key', model: 'claude-opus-5-5', fetch: net.fake })(ASK, '2026-12-01');
    assert.equal(answer.recipes[0]!.title, 'Tomato rice');
    const [req] = net.sent;
    assert.match(req!.url, /\/v1\/messages/);
    assert.equal(req!.headers.get('authorization'), 'Bearer test-key');
    assert.match(req!.headers.get('anthropic-beta') ?? '', /server-side-fallback-2026-07-01/);
    assert.equal(req!.body.model, 'claude-opus-5-5');
    assert.equal(req!.body.fallbacks, 'default');
    assert.deepEqual((req!.body.output_config as { effort: string }).effort, 'low');
    assert.equal((req!.body.output_config as { format: { type: string } }).format.type, 'json_schema');
    assert.equal('thinking' in req!.body, false, 'thinking cannot be switched off on this model; effort controls it');
    assert.doesNotMatch(JSON.stringify(req!.body), /test-key/);
  });

  test('a model without server-side fallback is called without it', async () => {
    const net = network(200, message(JSON.stringify(ANSWER)));
    await claudeRecipes({ apiKey: 'k', model: 'claude-haiku-5-5', fetch: net.fake })(ASK, '2026-12-01');
    assert.equal('fallbacks' in net.sent[0]!.body, false);
  });

  test('a refusal, a cut-off answer, broken JSON or a refused key: one generic error, nothing of theirs leaks', async () => {
    const cases = [network(200, message('{}', 'refusal')), network(200, message('{"recipes": [', 'max_tokens')), network(200, message('not json')), network(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } })];
    for (const net of cases) {
      await assert.rejects(claudeRecipes({ apiKey: 'k', model: 'claude-opus-5-5', fetch: net.fake })(ASK, '2026-12-01'), (err: { status: number; code: string; message: string }) => {
        assert.equal(err.status, 502);
        assert.equal(err.code, 'recipes_failed');
        assert.doesNotMatch(err.message, /api-key/);
        return true;
      });
    }
  });

  test('the provider busy: 503 recipes_busy', async () => {
    const net = network(429, { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } });
    await assert.rejects(claudeRecipes({ apiKey: 'k', model: 'claude-opus-5-5', fetch: net.fake })(ASK, '2026-12-01'), { status: 503, code: 'recipes_busy' });
  });
});

describe('the call to Gemini (no key needed: a fake network answers)', () => {
  const ASK: RecipeAsk = { items: [{ name: 'Rice', kind: 'leftover' }], diet: 'veg', serves: 2, language: 'hi' };
  function network(status: number, body: unknown) {
    const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
    const fake = (async (url: string | URL | Request, init?: RequestInit) => {
      sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    return { sent, fake };
  }
  const reply = (text: string, finishReason = 'STOP', extra: Record<string, unknown> = {}) => ({
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason }],
    usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 300 },
    ...extra,
  });
  const call = (net: ReturnType<typeof network>) => geminiRecipes({ apiKey: 'test-key', model: 'gemini-3.8-flash', fetch: net.fake })(ASK, '2026-12-01');

  test('sends the fixed answer shape as JSON schema, the prompt, and the key only in its header', async () => {
    const net = network(200, reply(JSON.stringify(ANSWER)));
    const answer = await call(net);
    assert.equal(answer.recipes[0]!.title, 'Tomato rice');
    const [req] = net.sent;
    assert.match(req!.url, /\/models\/gemini-3\.8-flash:generateContent$/);
    assert.equal(req!.headers.get('x-goog-api-key'), 'test-key');
    assert.doesNotMatch(req!.url + JSON.stringify(req!.body), /test-key/);
    const config = req!.body.generationConfig as Record<string, unknown>;
    assert.equal(config.responseMimeType, 'application/json');
    assert.deepEqual(config.responseJsonSchema, JSON.parse(JSON.stringify(ANSWER_SCHEMA)));
    assert.match(JSON.stringify(req!.body.systemInstruction), /Food safety comes first/);
    assert.match(JSON.stringify(req!.body.contents), /Language: Hindi/);
  });

  test('cut off, blocked for safety, a blocked prompt, broken JSON or a refused key: one generic error', async () => {
    const cases = [
      network(200, reply('{"recipes": [', 'MAX_TOKENS')),
      network(200, reply('', 'SAFETY')),
      network(200, { promptFeedback: { blockReason: 'SAFETY' } }),
      network(200, reply('not json')),
      network(400, { error: { code: 400, message: 'API key not valid.', status: 'INVALID_ARGUMENT' } }),
      network(403, { error: { code: 403, message: 'Permission denied', status: 'PERMISSION_DENIED' } }),
    ];
    for (const net of cases) {
      await assert.rejects(call(net), (err: { status: number; code: string; message: string }) => {
        assert.equal(err.status, 502);
        assert.equal(err.code, 'recipes_failed');
        assert.doesNotMatch(err.message, /key/i);
        return true;
      });
    }
  });

  test('out of quota or busy: 503 recipes_busy, quickly', async () => {
    const started = Date.now();
    const net = network(429, { error: { code: 429, message: 'Resource has been exhausted', status: 'RESOURCE_EXHAUSTED' } });
    await assert.rejects(call(net), { status: 503, code: 'recipes_busy' });
    assert.ok(Date.now() - started < 5000, 'no long silent retries while a phone waits');
  });
});

describe('which provider answers', () => {
  const KEYS = ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'RECIPE_PROVIDER', 'RECIPE_MODEL'] as const;
  function withEnv(values: Partial<Record<(typeof KEYS)[number], string>>, run: () => void) {
    const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
    for (const k of KEYS) delete process.env[k];
    Object.assign(process.env, values);
    try {
      run();
    } finally {
      for (const k of KEYS) if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
  test('no key: off; a Gemini key: Gemini; a Claude key: Claude; both: Gemini unless RECIPE_PROVIDER says otherwise', () => {
    withEnv({}, () => assert.equal(recipeConfig().provider, null));
    withEnv({ GEMINI_API_KEY: 'g' }, () => assert.deepEqual([recipeConfig().provider, recipeConfig().model, recipeConfig().apiKey], ['gemini', 'gemini-3.8-flash', 'g']));
    withEnv({ ANTHROPIC_API_KEY: 'a' }, () => assert.deepEqual([recipeConfig().provider, recipeConfig().model], ['anthropic', 'claude-opus-5-5']));
    withEnv({ GEMINI_API_KEY: 'g', ANTHROPIC_API_KEY: 'a' }, () => assert.equal(recipeConfig().provider, 'gemini'));
    withEnv({ GEMINI_API_KEY: 'g', ANTHROPIC_API_KEY: 'a', RECIPE_PROVIDER: 'anthropic' }, () => assert.equal(recipeConfig().apiKey, 'a'));
    withEnv({ GEMINI_API_KEY: 'g', RECIPE_MODEL: 'gemini-x' }, () => assert.equal(recipeConfig().model, 'gemini-x'));
    withEnv({ RECIPE_PROVIDER: 'openai' }, () => assert.throws(() => recipeConfig()));
  });
});
