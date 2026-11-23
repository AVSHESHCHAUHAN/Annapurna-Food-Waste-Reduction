import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import type { Repositories } from '../src/db/repositories.js';
import { upsertGoogleUser } from '../src/services/auth.js';
import { MemoryMailer } from '../src/services/email/index.js';

/**
 * End-to-end over the real routes, against the in-memory store.
 *
 * What this proves: routing, validation, auth, ownership rules, the log, and
 * the exact status codes and error bodies the app parses.
 *
 * What it does not prove: that the Mongoose adapter behaves identically. That
 * needs a real MongoDB, which is why the memory implementation clones
 * everything in and out — so a test cannot pass by mutating a shared object
 * in a way Mongo would never allow.
 *
 * Every test app gets its own inbox (MemoryMailer: the codes are read from
 * there) and its own clock, which tests move forward to expire codes and
 * tokens. The clock starts at the real time, because routes outside /auth
 * check tokens against the real clock.
 */

let app: Express;

class TestClock {
  private t = Date.now();
  now = () => new Date(this.t);
  advance(seconds: number) {
    this.t += seconds * 1000;
  }
}

type TestApp = { mailer: MemoryMailer; clock: TestClock; repos: Repositories };
const harness = new WeakMap<Express, TestApp>();

/**
 * The whole suite runs from one IP, so the real limits would trip partway
 * through and fail tests for the wrong reason. Dedicated tests lower them
 * and check they still work.
 */
function freshApp(options: { authRateLimit?: number; emailRateLimit?: number } = {}) {
  const parts: TestApp = { mailer: new MemoryMailer(), clock: new TestClock(), repos: createMemoryRepositories() };
  const a = createApp(parts.repos, {
    authRateLimit: 10_000,
    emailRateLimit: 10_000,
    ...options,
    mailer: parts.mailer,
    clock: parts.clock.now,
  });
  harness.set(a, parts);
  return a;
}

const parts = (a: Express) => {
  const found = harness.get(a);
  if (!found) throw new Error('not a test app');
  return found;
};

/** The 6-digit code in the newest email to `address`. */
function codeFor(a: Express, address: string): string {
  const message = parts(a).mailer.latestTo(address);
  assert.ok(message, `no email to ${address}`);
  const match = /\b(\d{6})\b/.exec(message.text);
  assert.ok(match?.[1], `no code in: ${message.text}`);
  return match[1];
}

/** "ap_rt=…" from a response's Set-Cookie, ready to send back as a Cookie header. */
function refreshCookie(res: request.Response): string {
  const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('ap_rt=') && !c.startsWith('ap_rt=;'));
  assert.ok(raw, `no refresh cookie in ${JSON.stringify(res.headers['set-cookie'])}`);
  return raw.split(';')[0] ?? '';
}

const ACCOUNT = {
  name: 'Rohit Kumar',
  email: 'rohit@example.com',
  password: 'correct-horse-battery',
  accountType: 'buyer' as const,
};

const FOOD = {
  name: 'Milk',
  category: 'dairy' as const,
  quantity: 1,
  unit: 'L',
  purchaseDate: '2026-09-18T00:00:00.000Z',
  expiryDate: '2026-09-22T00:00:00.000Z',
  storageLocation: 'fridge' as const,
  price: 68,
};

type SignUpOverrides = Partial<Omit<typeof ACCOUNT, 'accountType'>> & {
  accountType?: 'buyer' | 'business' | 'ngo';
  businessName?: string;
  language?: 'en' | 'hi';
};

type SignedIn = {
  token: string;
  tokenExpiresAt: string;
  user: { id: string; name: string; email: string; emailVerified: boolean } & Record<string, unknown>;
  cookie: string;
};

/** Register, read the code from the inbox, verify: a signed-in account. */
async function signUp(a: Express, overrides: SignUpOverrides = {}): Promise<SignedIn> {
  const account = { ...ACCOUNT, ...overrides };
  const registered = await request(a).post('/v1/auth/register').send(account);
  assert.equal(registered.status, 202, `register failed: ${JSON.stringify(registered.body)}`);
  const res = await request(a)
    .post('/v1/auth/verify-email')
    .send({ email: account.email, code: codeFor(a, account.email) });
  assert.equal(res.status, 200, `verify failed: ${JSON.stringify(res.body)}`);
  return { ...(res.body as Omit<SignedIn, 'cookie'>), cookie: refreshCookie(res) };
}

async function logIn(a: Express, email = ACCOUNT.email, password = ACCOUNT.password): Promise<SignedIn> {
  const res = await request(a).post('/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200, `login failed: ${JSON.stringify(res.body)}`);
  return { ...(res.body as Omit<SignedIn, 'cookie'>), cookie: refreshCookie(res) };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const refresh = (a: Express, cookie: string) => request(a).post('/v1/auth/refresh').set('Cookie', cookie);

describe('health', () => {
  before(() => {
    app = freshApp();
  });

  test('reports which store it is running on', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.store, 'memory');
  });

  test('an unknown path returns the error shape the app parses', async () => {
    const res = await request(app).get('/v1/nope');
    assert.equal(res.status, 404);
    assert.equal(typeof res.body.message, 'string');
  });
});

describe('sign-up with an email code', () => {
  test('register sends a code and signs nobody in yet', async () => {
    const a = freshApp();
    const res = await request(a).post('/v1/auth/register').send(ACCOUNT);
    assert.equal(res.status, 202);
    assert.deepEqual(res.body, { sent: true, email: ACCOUNT.email });
    assert.equal(res.headers['set-cookie'], undefined);

    const mail = parts(a).mailer.latestTo(ACCOUNT.email);
    assert.ok(mail);
    assert.match(mail.text, /\b\d{6}\b/);
    // Phones show subjects on the lock screen: the code is never there.
    assert.doesNotMatch(mail.subject, /\d{6}/);

    const login = await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: ACCOUNT.password });
    assert.equal(login.status, 403);
    assert.equal(login.body.code, 'email_unverified');
  });

  test('the right code signs in: access token in the body, refresh token only in an httpOnly cookie', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const res = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: codeFor(a, ACCOUNT.email) });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.emailVerified, true);
    const minutesLeft = (Date.parse(res.body.tokenExpiresAt) - parts(a).clock.now().getTime()) / 60_000;
    assert.ok(minutesLeft > 14 && minutesLeft <= 15, `access token lasts ${minutesLeft} minutes`);

    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('ap_rt='));
    assert.ok(cookie);
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Path=\/v1\/auth/);
    // The refresh token is never in a body, where page scripts could read it.
    assert.equal(JSON.stringify(res.body).includes(refreshCookie(res).slice('ap_rt='.length)), false);

    // Nothing private leaves the server, under any key.
    for (const key of ['passwordHash', 'pushTokens', 'tokenVersion']) assert.equal(key in res.body.user, false, key);
    assert.equal(JSON.stringify(res.body).includes('$2a$'), false);
  });

  test('a wrong code names the code field', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const right = codeFor(a, ACCOUNT.email);
    const wrong = right === '000000' ? '111111' : '000000';
    const res = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: wrong });
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'code');
    assert.equal(res.body.code, 'code_invalid');
  });

  test('five wrong tries use the code up: the right one fails after that', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const right = codeFor(a, ACCOUNT.email);
    const wrong = right === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i += 1) {
      const res = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: wrong });
      assert.equal(res.status, 400);
    }
    const late = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: right });
    assert.equal(late.status, 400);
  });

  test('a code expires after 10 minutes', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const code = codeFor(a, ACCOUNT.email);
    parts(a).clock.advance(10 * 60);
    const res = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code });
    assert.equal(res.status, 400);
  });

  test('only the newest code works, and a new one is not sent within a minute', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const first = codeFor(a, ACCOUNT.email);

    await request(a).post('/v1/auth/resend-code').send({ email: ACCOUNT.email });
    assert.equal(parts(a).mailer.sent.length, 1, 'resent within the cooldown');

    parts(a).clock.advance(61);
    const resent = await request(a).post('/v1/auth/resend-code').send({ email: ACCOUNT.email });
    assert.equal(resent.status, 202);
    const second = codeFor(a, ACCOUNT.email);

    if (first !== second) {
      const old = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: first });
      assert.equal(old.status, 400);
    }
    const ok = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: second });
    assert.equal(ok.status, 200);
  });

  test('register answers the same for a new, an unverified and a verified address', async () => {
    const a = freshApp();
    await signUp(a); // verified
    const verified = await request(a).post('/v1/auth/register').send({ ...ACCOUNT, password: 'someone-elses-pass' });
    const unverifiedFirst = await request(a).post('/v1/auth/register').send({ ...ACCOUNT, email: 'new@example.com' });
    const unverifiedAgain = await request(a).post('/v1/auth/register').send({ ...ACCOUNT, email: 'new@example.com' });

    for (const res of [verified, unverifiedFirst, unverifiedAgain]) assert.equal(res.status, 202);
    assert.deepEqual(Object.keys(verified.body).sort(), Object.keys(unverifiedFirst.body).sort());
    assert.equal(verified.body.sent, true);

    // The owner of the verified address gets told, gets no code, and keeps
    // their password.
    const notice = parts(a).mailer.latestTo(ACCOUNT.email);
    assert.match(notice?.subject ?? '', /already have/);
    assert.doesNotMatch(notice?.text ?? '', /\b\d{6}\b/);
    assert.equal((await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: ACCOUNT.password })).status, 200);
    assert.equal((await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'someone-elses-pass' })).status, 401);
  });

  test('case cannot create a second account', async () => {
    const a = freshApp();
    await signUp(a);
    const res = await request(a).post('/v1/auth/register').send({ ...ACCOUNT, email: 'ROHIT@EXAMPLE.COM' });
    assert.equal(res.status, 202);
    assert.match(parts(a).mailer.latestTo(ACCOUNT.email)?.subject ?? '', /already have/);
  });

  test('signing up again before verifying replaces the password: nobody had proved the address', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send({ ...ACCOUNT, password: 'squatters-password' });
    parts(a).clock.advance(61);
    await request(a).post('/v1/auth/register').send({ ...ACCOUNT, password: 'owners-password' });
    const verified = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: codeFor(a, ACCOUNT.email) });
    assert.equal(verified.status, 200);

    assert.equal((await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'owners-password' })).status, 200);
    assert.equal((await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'squatters-password' })).status, 401);
  });

  test('verify-email does not reveal whether an address has an account', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const right = codeFor(a, ACCOUNT.email);
    const wrong = right === '000000' ? '111111' : '000000';
    const known = await request(a).post('/v1/auth/verify-email').send({ email: ACCOUNT.email, code: wrong });
    const unknown = await request(a).post('/v1/auth/verify-email').send({ email: 'nobody@example.com', code: wrong });
    assert.equal(known.status, unknown.status);
    assert.deepEqual(known.body, unknown.body);
  });

  test('emails go out in the language the person chose', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send({ ...ACCOUNT, language: 'hi' });
    const mail = parts(a).mailer.latestTo(ACCOUNT.email);
    assert.match(mail?.subject ?? '', /अन्नपूर्णा/);
  });

  test('a short password is rejected with the password field named', async () => {
    const res = await request(freshApp())
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, password: 'short' });
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'password');
  });

  test('nobody can sign up as an admin, or as an account type that does not exist', async () => {
    for (const accountType of ['admin', 'consumer', 'volunteer']) {
      const res = await request(freshApp())
        .post('/v1/auth/register')
        .send({ ...ACCOUNT, accountType });
      assert.equal(res.status, 400, accountType);
      assert.equal(res.body.field, 'accountType', accountType);
    }
  });

  test('a business account must have a business name', async () => {
    const res = await request(freshApp())
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, accountType: 'business' });
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'businessName');
  });
});

describe('sign-in and sessions', () => {
  before(async () => {
    app = freshApp();
    await signUp(app);
  });

  test('login works and a wrong password does not', async () => {
    const ok = await request(app).post('/v1/auth/login').send({ email: ACCOUNT.email, password: ACCOUNT.password });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
    const bad = await request(app).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'wrong-password' });
    assert.equal(bad.status, 401);
  });

  test('an unknown email fails the same way a wrong password does', async () => {
    // Different messages here would let anyone check which emails have
    // accounts, one request at a time.
    const unknown = await request(app).post('/v1/auth/login').send({ email: 'nobody@example.com', password: ACCOUNT.password });
    const wrong = await request(app).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'wrong-password' });
    assert.equal(unknown.status, wrong.status);
    assert.equal(unknown.body.message, wrong.body.message);
  });

  test('/auth/me needs a token, and rejects a forged one', async () => {
    assert.equal((await request(app).get('/v1/auth/me')).status, 401);
    assert.equal((await request(app).get('/v1/auth/me').set(auth('not.a.real.token'))).status, 401);
  });

  test('an access token stops working after 15 minutes', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    assert.equal((await request(a).get('/v1/auth/me').set(auth(token))).status, 200);
    parts(a).clock.advance(15 * 60 + 1);
    assert.equal((await request(a).get('/v1/auth/me').set(auth(token))).status, 401);
  });

  test('refresh swaps the cookie for a new one and gives a fresh access token', async () => {
    const a = freshApp();
    const { cookie } = await signUp(a);
    parts(a).clock.advance(20 * 60);

    const res = await refresh(a, cookie);
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    const next = refreshCookie(res);
    assert.notEqual(next, cookie);
    assert.equal((await request(a).get('/v1/auth/me').set(auth(res.body.token))).status, 200);
  });

  test('an old refresh token used again after the grace period ends that session', async () => {
    const a = freshApp();
    const { cookie } = await signUp(a);
    const next = refreshCookie(await refresh(a, cookie));

    parts(a).clock.advance(31);
    assert.equal((await refresh(a, cookie)).status, 401);
    // The stolen copy was replayed: the device's current token dies too.
    assert.equal((await refresh(a, next)).status, 401);
  });

  test('two refreshes at once (two tabs) do not log the device out', async () => {
    const a = freshApp();
    const { cookie } = await signUp(a);
    const next = refreshCookie(await refresh(a, cookie));
    assert.equal((await refresh(a, cookie)).status, 401);
    assert.equal((await refresh(a, next)).status, 200);
  });

  test('logout ends this device only', async () => {
    const a = freshApp();
    const phone = await signUp(a);
    const laptop = await logIn(a);

    const out = await request(a).post('/v1/auth/logout').set('Cookie', phone.cookie);
    assert.equal(out.status, 204);
    assert.equal((await refresh(a, phone.cookie)).status, 401);
    assert.equal((await refresh(a, laptop.cookie)).status, 200);
  });

  test('log out everywhere ends every device and every access token', async () => {
    const a = freshApp();
    const phone = await signUp(a);
    const laptop = await logIn(a);

    assert.equal((await request(a).post('/v1/auth/logout-all').set(auth(phone.token))).status, 204);
    assert.equal((await request(a).get('/v1/auth/me').set(auth(laptop.token))).status, 401);
    assert.equal((await refresh(a, laptop.cookie)).status, 401);
    assert.equal((await refresh(a, phone.cookie)).status, 401);
  });

  test('refresh and logout refuse other websites; CORS never lets them read responses', async () => {
    const a = freshApp();
    const { cookie } = await signUp(a);

    const evil = await refresh(a, cookie).set('Origin', 'https://evil.example');
    assert.equal(evil.status, 403);
    const out = await request(a).post('/v1/auth/logout').set('Cookie', cookie).set('Origin', 'https://evil.example');
    assert.equal(out.status, 403);

    const ours = await refresh(a, cookie).set('Origin', 'http://localhost:5173');
    assert.equal(ours.status, 200);
    assert.equal(ours.headers['access-control-allow-origin'], 'http://localhost:5173');

    const preflight = await request(a)
      .options('/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  });

  test('too many code emails to one address are refused, whether or not it has an account', async () => {
    const a = freshApp({ emailRateLimit: 2 });
    for (const address of ['someone@example.com', 'nobody@example.com']) {
      for (let i = 0; i < 2; i += 1) {
        assert.equal((await request(a).post('/v1/auth/forgot-password').send({ email: address })).status, 202);
      }
      assert.equal((await request(a).post('/v1/auth/forgot-password').send({ email: address })).status, 429);
    }
  });
});

describe('password reset', () => {
  test('forgot-password says the same thing whether or not the account exists', async () => {
    const a = freshApp();
    await signUp(a);
    const known = await request(a).post('/v1/auth/forgot-password').send({ email: ACCOUNT.email });
    const unknown = await request(a).post('/v1/auth/forgot-password').send({ email: 'nobody@example.com' });
    assert.equal(known.status, 202);
    assert.equal(unknown.status, 202);
    assert.deepEqual(known.body, unknown.body);
    assert.equal(parts(a).mailer.latestTo('nobody@example.com'), undefined);
  });

  test('a reset code sets a new password and signs out every other device', async () => {
    const a = freshApp();
    const phone = await signUp(a);
    await request(a).post('/v1/auth/forgot-password').send({ email: ACCOUNT.email });

    const res = await request(a)
      .post('/v1/auth/reset-password')
      .send({ email: ACCOUNT.email, code: codeFor(a, ACCOUNT.email), password: 'a-brand-new-password' });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);

    assert.equal((await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: ACCOUNT.password })).status, 401);
    assert.equal((await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'a-brand-new-password' })).status, 200);
    assert.equal((await request(a).get('/v1/auth/me').set(auth(phone.token))).status, 401);
    assert.equal((await refresh(a, phone.cookie)).status, 401);
  });

  test('a reset code works once', async () => {
    const a = freshApp();
    await signUp(a);
    await request(a).post('/v1/auth/forgot-password').send({ email: ACCOUNT.email });
    const code = codeFor(a, ACCOUNT.email);
    const first = await request(a).post('/v1/auth/reset-password').send({ email: ACCOUNT.email, code, password: 'first-new-password' });
    const second = await request(a).post('/v1/auth/reset-password').send({ email: ACCOUNT.email, code, password: 'second-new-password' });
    assert.equal(first.status, 200);
    assert.equal(second.status, 400);
  });

  test('a sign-up code cannot be used to reset a password', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send(ACCOUNT);
    const signUpCode = codeFor(a, ACCOUNT.email);
    const res = await request(a)
      .post('/v1/auth/reset-password')
      .send({ email: ACCOUNT.email, code: signUpCode, password: 'hijacked-password' });
    assert.equal(res.status, 400);
  });
});

describe('profile', () => {
  test('a signed-in user can read and edit their own profile', async () => {
    const a = freshApp();
    const session = await signUp(a);

    const me = await request(a).get('/v1/auth/me').set(auth(session.token));
    assert.equal(me.status, 200);
    assert.equal(me.body.email, ACCOUNT.email);

    const patched = await request(a)
      .patch('/v1/auth/me')
      .set(auth(session.token))
      .send({ name: 'Rohit K', phone: '9876543210' });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.name, 'Rohit K');
    assert.equal(patched.body.phone, '9876543210');
  });

  test('email cannot be changed through the profile patch', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    await request(a).patch('/v1/auth/me').set(auth(token)).send({ email: 'hijack@example.com' });
    const me = await request(a).get('/v1/auth/me').set(auth(token));
    assert.equal(me.body.email, ACCOUNT.email);
  });

  test('a buyer starts verified; a business and an NGO start unverified', async () => {
    const a = freshApp();
    const buyer = await signUp(a);
    const business = await signUp(a, { email: 'shop@example.com', accountType: 'business', businessName: 'Sharma Restaurant' });
    const ngo = await signUp(a, { email: 'ngo@example.com', accountType: 'ngo' });

    const status = async (token: string) => (await request(a).get('/v1/auth/me').set(auth(token))).body.verificationStatus;
    assert.equal(await status(buyer.token), 'verified');
    assert.equal(await status(business.token), 'unverified');
    assert.equal(await status(ngo.token), 'unverified');
  });

  test('push tokens and the token version never leave the server', async () => {
    const a = freshApp();
    const session = await signUp(a);
    const me = await request(a).get('/v1/auth/me').set(auth(session.token));
    for (const key of ['pushTokens', 'tokenVersion', 'passwordHash']) {
      assert.equal(key in session.user, false, key);
      assert.equal(key in me.body, false, key);
    }
  });

  test('nobody can verify themselves, skip the email code or make themselves admin', async () => {
    const a = freshApp();
    const sneaky = { verificationStatus: 'verified', isAdmin: true, verifiedAt: '2026-01-01T00:00:00.000Z', emailVerified: true, tokenVersion: 99 };

    // Not at sign-up: the email still has to be proved…
    const res = await request(a)
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, email: 'biz@example.com', accountType: 'business', businessName: 'X', ...sneaky });
    assert.equal(res.status, 202);
    const early = await request(a).post('/v1/auth/login').send({ email: 'biz@example.com', password: ACCOUNT.password });
    assert.equal(early.status, 403);

    const verified = await request(a).post('/v1/auth/verify-email').send({ email: 'biz@example.com', code: codeFor(a, 'biz@example.com') });
    assert.equal(verified.body.user.verificationStatus, 'unverified');
    assert.notEqual(verified.body.user.isAdmin, true);

    // …and not through the profile patch.
    await request(a).patch('/v1/auth/me').set(auth(verified.body.token)).send(sneaky);
    const me = await request(a).get('/v1/auth/me').set(auth(verified.body.token));
    assert.equal(me.body.verificationStatus, 'unverified');
    assert.notEqual(me.body.isAdmin, true);
    assert.equal(me.body.verifiedAt, undefined);
  });
});

describe('Google sign-in', () => {
  test('on an address someone signed up for but never verified, their password is cleared', async () => {
    const a = freshApp();
    await request(a).post('/v1/auth/register').send({ ...ACCOUNT, password: 'squatters-password' });

    const { repos, mailer, clock } = parts(a);
    const user = await upsertGoogleUser({ repos, mailer, now: clock.now }, { email: ACCOUNT.email, name: 'Rohit' });
    assert.equal(user.emailVerified, true);
    assert.equal(user.passwordHash, null);

    const login = await request(a).post('/v1/auth/login').send({ email: ACCOUNT.email, password: 'squatters-password' });
    assert.equal(login.status, 401);
  });
});

describe('inventory', () => {
  test('every route needs a token', async () => {
    const a = freshApp();
    for (const [method, path] of [
      ['get', '/v1/inventory'],
      ['get', '/v1/inventory/activity'],
      ['post', '/v1/inventory'],
    ] as const) {
      const res = await request(a)[method](path).send({});
      assert.equal(res.status, 401, `${method} ${path} should need auth`);
    }
  });

  test('adding food returns it with an id and logs it', async () => {
    const a = freshApp();
    const { token } = await signUp(a);

    const created = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);
    assert.equal(created.status, 201);
    assert.ok(created.body.id);
    assert.equal(created.body.consumed, false);
    // The app destructures `id`; `_id` would break every screen silently.
    assert.equal(created.body._id, undefined);

    const log = await request(a).get('/v1/inventory/activity').set(auth(token));
    assert.equal(log.status, 200);
    assert.equal(log.body.length, 1);
    assert.equal(log.body[0].kind, 'added');
  });

  test('rejects a quantity of zero with the field named', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const res = await request(a)
      .post('/v1/inventory')
      .set(auth(token))
      .send({ ...FOOD, quantity: 0 });
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'quantity');
  });

  test('marking used logs it, and putting it back removes that line', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const created = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);
    const id = created.body.id;

    await request(a).patch(`/v1/inventory/${id}`).set(auth(token)).send({ consumed: true });
    let log = await request(a).get('/v1/inventory/activity').set(auth(token));
    assert.equal(log.body.filter((e: { kind: string }) => e.kind === 'consumed').length, 1);

    // Undoing has to take the saved figure back down, or the numbers drift
    // up every time someone corrects a mis-tap.
    await request(a).patch(`/v1/inventory/${id}`).set(auth(token)).send({ consumed: false });
    log = await request(a).get('/v1/inventory/activity').set(auth(token));
    assert.equal(log.body.filter((e: { kind: string }) => e.kind === 'consumed').length, 0);
  });

  test('marking used twice does not log it twice', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const created = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);

    await request(a).patch(`/v1/inventory/${created.body.id}`).set(auth(token)).send({ consumed: true });
    await request(a).patch(`/v1/inventory/${created.body.id}`).set(auth(token)).send({ consumed: true });

    const log = await request(a).get('/v1/inventory/activity').set(auth(token));
    assert.equal(log.body.filter((e: { kind: string }) => e.kind === 'consumed').length, 1);
  });

  test('discarded and removed are logged differently', async () => {
    const a = freshApp();
    const { token } = await signUp(a);

    const binned = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);
    await request(a).delete(`/v1/inventory/${binned.body.id}?reason=discarded`).set(auth(token));

    const typo = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);
    await request(a).delete(`/v1/inventory/${typo.body.id}`).set(auth(token));

    const log = await request(a).get('/v1/inventory/activity').set(auth(token));
    const kinds = log.body.map((e: { kind: string }) => e.kind);
    assert.equal(kinds.filter((k: string) => k === 'discarded').length, 1);
    // No reason given means a correction, which counts as neither saved nor
    // wasted — counting a typo as waste makes the figures worse than reality.
    assert.equal(kinds.filter((k: string) => k === 'removed').length, 1);
  });

  test('a nonsense delete reason is rejected rather than silently treated as waste', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const created = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);

    const res = await request(a)
      .delete(`/v1/inventory/${created.body.id}?reason=eaten-by-the-dog`)
      .set(auth(token));
    assert.equal(res.status, 400);
  });

  test('one account cannot see, edit or delete another account’s food', async () => {
    const a = freshApp();
    const mine = await signUp(a);
    const theirs = await signUp(a, { email: 'other@example.com' });

    const created = await request(a).post('/v1/inventory').set(auth(mine.token)).send(FOOD);
    const id = created.body.id;

    assert.equal((await request(a).get(`/v1/inventory/${id}`).set(auth(theirs.token))).status, 404);
    assert.equal(
      (await request(a).patch(`/v1/inventory/${id}`).set(auth(theirs.token)).send({ name: 'Theirs' }))
        .status,
      404
    );
    assert.equal((await request(a).delete(`/v1/inventory/${id}`).set(auth(theirs.token))).status, 404);

    // And mine is untouched.
    const still = await request(a).get(`/v1/inventory/${id}`).set(auth(mine.token));
    assert.equal(still.status, 200);
    assert.equal(still.body.name, FOOD.name);
  });

  test('each account only lists its own food', async () => {
    const a = freshApp();
    const mine = await signUp(a);
    const theirs = await signUp(a, { email: 'other@example.com' });

    await request(a).post('/v1/inventory').set(auth(mine.token)).send(FOOD);
    await request(a).post('/v1/inventory').set(auth(theirs.token)).send({ ...FOOD, name: 'Curd' });

    const mineList = await request(a).get('/v1/inventory').set(auth(mine.token));
    assert.equal(mineList.body.length, 1);
    assert.equal(mineList.body[0].name, 'Milk');

    const theirsLog = await request(a).get('/v1/inventory/activity').set(auth(theirs.token));
    assert.equal(theirsLog.body.length, 1);
    assert.equal(theirsLog.body[0].name, 'Curd');
  });

  test('a patch cannot move an item to another account', async () => {
    const a = freshApp();
    const mine = await signUp(a);
    const theirs = await signUp(a, { email: 'other@example.com' });
    const created = await request(a).post('/v1/inventory').set(auth(mine.token)).send(FOOD);

    await request(a)
      .patch(`/v1/inventory/${created.body.id}`)
      .set(auth(mine.token))
      .send({ userId: theirs.user.id, id: 'something-else' });

    const still = await request(a).get(`/v1/inventory/${created.body.id}`).set(auth(mine.token));
    assert.equal(still.status, 200);
    assert.equal(still.body.userId, mine.user.id);
  });

  test('a made-up item id returns 404, not a crash', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const res = await request(a).get('/v1/inventory/not-a-real-id').set(auth(token));
    assert.equal(res.status, 404);
  });
});

describe('rate limiting', () => {
  test('too many sign-in attempts from one address are refused', async () => {
    const a = createApp(createMemoryRepositories(), { authRateLimit: 3 });

    // Three wrong guesses are allowed through and fail on their merits.
    for (let i = 0; i < 3; i += 1) {
      const res = await request(a)
        .post('/v1/auth/login')
        .send({ email: 'someone@example.com', password: `guess-${i}` });
      assert.equal(res.status, 401);
    }

    // The fourth is refused before the password is even checked, which is
    // what stops a leaked email list being worked through at speed.
    const blocked = await request(a)
      .post('/v1/auth/login')
      .send({ email: 'someone@example.com', password: 'guess-4' });
    assert.equal(blocked.status, 429);
  });
});

describe('photos', () => {
  test('a base64 image is refused where a URL belongs', async () => {
    const a = freshApp();
    const { token } = await signUp(a);

    const res = await request(a)
      .post('/v1/inventory')
      .set(auth(token))
      .send({ ...FOOD, imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQ' });

    // Storing it would put ~160 KB in the document and return it on every
    // list request forever. Fail loudly and point at the upload route.
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'imageUrl');
    assert.match(res.body.message, /media\/upload/);
  });

  test('a real URL is accepted and stored', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const url = 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800/resqfood/x.jpg';

    const res = await request(a)
      .post('/v1/inventory')
      .set(auth(token))
      .send({ ...FOOD, imageUrl: url });

    assert.equal(res.status, 201);
    assert.equal(res.body.imageUrl, url);
  });

  test('a patch cannot sneak base64 in either', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const created = await request(a).post('/v1/inventory').set(auth(token)).send(FOOD);

    const res = await request(a)
      .patch(`/v1/inventory/${created.body.id}`)
      .set(auth(token))
      .send({ imageUrl: 'data:image/png;base64,iVBORw0KGgo' });

    assert.equal(res.status, 400);
  });

  test('uploading needs a token', async () => {
    const a = freshApp();
    const res = await request(a).post('/v1/media/upload').send({ image: 'data:image/jpeg;base64,x' });
    assert.equal(res.status, 401);
  });

  test('upload refuses something that is not an image', async () => {
    const a = freshApp();
    const { token } = await signUp(a);
    const res = await request(a)
      .post('/v1/media/upload')
      .set(auth(token))
      .send({ image: 'https://example.com/not-a-data-uri.jpg' });
    assert.equal(res.status, 400);
  });
});

describe('request limits', () => {
  test('ordinary routes refuse bodies over 100 KB with 413, not a crash', async () => {
    const res = await request(freshApp())
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, name: 'x'.repeat(120 * 1024) });
    assert.equal(res.status, 413);
    assert.equal(typeof res.body.message, 'string');
  });

  test('the photo upload still accepts a large body', async () => {
    // Not signed in, so it is refused — but by the sign-in check (401),
    // after the 1 MB body was read, not by the size limit (413).
    const res = await request(freshApp())
      .post('/v1/media/upload')
      .send({ image: `data:image/jpeg;base64,${'A'.repeat(1024 * 1024)}` });
    assert.equal(res.status, 401);
  });

  test('a body that is not JSON is a 400, not a server error', async () => {
    const res = await request(freshApp())
      .post('/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "a@b.com", oops');
    assert.equal(res.status, 400);
    assert.equal(res.body.detail, undefined);
  });
});

describe('visitor IPs behind Azure', () => {
  const attempt = (a: Express, ip: string) =>
    request(a).post('/v1/auth/login').set('X-Forwarded-For', ip).send({ email: 'x@example.com', password: 'wrong-password' });

  test('trusting Azure\'s one front end, each visitor gets their own sign-in limit', async () => {
    const a = createApp(createMemoryRepositories(), { authRateLimit: 1, trustProxyHops: 1, mailer: new MemoryMailer() });
    assert.equal((await attempt(a, '203.0.113.7')).status, 401);
    assert.equal((await attempt(a, '203.0.113.7')).status, 429);
    // Someone else, through the same front end, is not locked out.
    assert.equal((await attempt(a, '198.51.100.9')).status, 401);
  });

  test('trusting nobody, a forged X-Forwarded-For cannot dodge the limit', async () => {
    const a = createApp(createMemoryRepositories(), { authRateLimit: 1, trustProxyHops: 0, mailer: new MemoryMailer() });
    assert.equal((await attempt(a, '203.0.113.7')).status, 401);
    assert.equal((await attempt(a, '198.51.100.9')).status, 429);
  });
});

