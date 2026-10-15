import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';

/**
 * /v1/ai/ask against a fake OpenAI-compatible provider.
 *
 * Proves AI_BASE_URL is honoured (so a free-tier provider such as Gemini's
 * compatibility endpoint can be used), that the key travels only as a bearer
 * header to the provider, and that provider failures reach the app as a
 * generic message rather than the provider's own error text.
 *
 * env.ts reads the environment once at import, so it is set here before the
 * app is imported. node:test runs each file in its own process.
 */

type Seen = { path: string; auth: string; body: { model?: string; messages?: { role: string; content: string }[] } };
const seen: Seen[] = [];
let reply: { status: number; body: unknown } = { status: 200, body: {} };
let provider: http.Server;

before(async () => {
  provider = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      seen.push({ path: req.url ?? '', auth: String(req.headers.authorization), body: JSON.parse(raw || '{}') });
      res.writeHead(reply.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => provider.listen(0, '127.0.0.1', resolve));
  const { port } = provider.address() as AddressInfo;
  // Trailing slash on purpose: Gemini's documented base URL ends in "/openai/".
  process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1beta/openai/`;
  process.env.AI_API_KEY = 'test-key-not-real';
  process.env.AI_MODEL = 'test-model';
});

after(() => provider.close());

async function appWithUser() {
  const { createApp } = await import('../src/app.js');
  const { createMemoryRepositories } = await import('../src/db/memory/index.js');
  const app = createApp(createMemoryRepositories(), { authRateLimit: 10_000 });
  const res = await request(app).post('/v1/auth/register').send({
    name: 'Asha',
    email: `asha${Date.now()}@example.com`,
    password: 'correct-horse-battery',
    phone: '9876500001',
    accountType: 'consumer',
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { app, auth: { Authorization: `Bearer ${res.body.token}` } };
}

const ask = { question: 'What should I cook first?', inventory: [{ name: 'Milk', category: 'dairy', expiryDate: '2026-10-16T00:00:00.000Z' }] };

describe('ai: OpenAI-compatible provider', () => {
  test('calls <AI_BASE_URL>/chat/completions with the key, model and inventory, and returns the answer', async () => {
    reply = { status: 200, body: { choices: [{ message: { content: 'Make kheer with the milk tonight.' } }] } };
    const { app, auth } = await appWithUser();
    const res = await request(app).post('/v1/ai/ask').set(auth).send(ask);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.text, 'Make kheer with the milk tonight.');
    const call = seen.at(-1)!;
    assert.equal(call.path, '/v1beta/openai/chat/completions');
    assert.equal(call.auth, 'Bearer test-key-not-real');
    assert.equal(call.body.model, 'test-model');
    assert.match(call.body.messages!.at(-1)!.content, /Milk/);
  });

  test('a provider key or billing error reaches the app as a generic message', async () => {
    reply = { status: 401, body: { error: { message: 'Incorrect API key provided: test-****' } } };
    const { app, auth } = await appWithUser();
    const res = await request(app).post('/v1/ai/ask').set(auth).send(ask);
    assert.equal(res.status, 503);
    assert.equal(res.body.message, 'The assistant is unavailable right now.');
    assert.doesNotMatch(JSON.stringify(res.body), /API key|test-/);
  });

  test('asking needs a signed-in user', async () => {
    const { app } = await appWithUser();
    assert.equal((await request(app).post('/v1/ai/ask').send(ask)).status, 401);
  });
});
