import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';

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
 */

let app: Express;

/**
 * The whole suite runs from one IP, so the real limit of 20 would trip
 * partway through and fail tests for the wrong reason. A dedicated test
 * below lowers it and checks it still works.
 */
function freshApp() {
  return createApp(createMemoryRepositories(), { authRateLimit: 10_000 });
}

const ACCOUNT = {
  name: 'Rohit Kumar',
  email: 'rohit@example.com',
  password: 'correct-horse-battery',
  accountType: 'consumer' as const,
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
  accountType?: 'consumer' | 'business' | 'ngo';
  businessName?: string;
};

async function signUp(a: Express, overrides: SignUpOverrides = {}) {
  const res = await request(a).post('/v1/auth/register').send({ ...ACCOUNT, ...overrides });
  assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
  return res.body as { token: string; user: { id: string; name: string } };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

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

describe('auth', () => {
  before(() => {
    app = freshApp();
  });

  test('register returns a token and a user with no password hash', async () => {
    const res = await request(app).post('/v1/auth/register').send(ACCOUNT);
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, ACCOUNT.email);
    // The hash must never leave the server, under any key.
    assert.equal(res.body.user.passwordHash, undefined);
    assert.equal(JSON.stringify(res.body).includes('$2a$'), false);
  });

  test('a duplicate email names the field so the form can highlight it', async () => {
    const res = await request(app).post('/v1/auth/register').send(ACCOUNT);
    assert.equal(res.status, 409);
    assert.equal(res.body.field, 'email');
  });

  test('email is stored lowercase, so case cannot create a second account', async () => {
    const res = await request(app)
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, email: 'ROHIT@EXAMPLE.COM' });
    assert.equal(res.status, 409);
  });

  test('a short password is rejected with the password field named', async () => {
    const res = await request(app)
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, email: 'new@example.com', password: 'short' });
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'password');
  });

  test('a business account must have a business name', async () => {
    const res = await request(app)
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, email: 'biz@example.com', accountType: 'business' });
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'businessName');
  });

  test('login works and a wrong password does not', async () => {
    const ok = await request(app)
      .post('/v1/auth/login')
      .send({ email: ACCOUNT.email, password: ACCOUNT.password });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);

    const bad = await request(app)
      .post('/v1/auth/login')
      .send({ email: ACCOUNT.email, password: 'wrong-password' });
    assert.equal(bad.status, 401);
  });

  test('an unknown email fails the same way a wrong password does', async () => {
    // Different messages here would let anyone check which emails have
    // accounts, one request at a time.
    const unknown = await request(app)
      .post('/v1/auth/login')
      .send({ email: 'nobody@example.com', password: ACCOUNT.password });
    const wrong = await request(app)
      .post('/v1/auth/login')
      .send({ email: ACCOUNT.email, password: 'wrong-password' });

    assert.equal(unknown.status, wrong.status);
    assert.equal(unknown.body.message, wrong.body.message);
  });

  test('forgot-password says the same thing whether or not the account exists', async () => {
    const known = await request(app).post('/v1/auth/forgot-password').send({ email: ACCOUNT.email });
    const unknown = await request(app)
      .post('/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' });

    assert.equal(known.status, 200);
    assert.deepEqual(known.body, unknown.body);
  });

  test('/auth/me needs a token, and rejects a forged one', async () => {
    assert.equal((await request(app).get('/v1/auth/me')).status, 401);
    assert.equal(
      (await request(app).get('/v1/auth/me').set(auth('not.a.real.token'))).status,
      401
    );
  });

  test('a signed-in user can read and edit their own profile', async () => {
    const { token } = await signUp(freshApp());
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

    void token;
  });

  test('email cannot be changed through the profile patch', async () => {
    const a = freshApp();
    const { token } = await signUp(a);

    await request(a).patch('/v1/auth/me').set(auth(token)).send({ email: 'hijack@example.com' });

    const me = await request(a).get('/v1/auth/me').set(auth(token));
    assert.equal(me.body.email, ACCOUNT.email);
  });

  test('a household starts verified; a business and an NGO start unverified', async () => {
    const a = freshApp();
    const consumer = await signUp(a);
    const business = await signUp(a, {
      email: 'shop@example.com',
      accountType: 'business',
      businessName: 'Sharma Restaurant',
    });
    const ngo = await signUp(a, { email: 'ngo@example.com', accountType: 'ngo' });

    const status = async (token: string) =>
      (await request(a).get('/v1/auth/me').set(auth(token))).body.verificationStatus;
    assert.equal(await status(consumer.token), 'verified');
    assert.equal(await status(business.token), 'unverified');
    assert.equal(await status(ngo.token), 'unverified');
  });

  test('push tokens never leave the server', async () => {
    const a = freshApp();
    const session = await signUp(a);
    assert.equal('pushTokens' in session.user, false);
    const me = await request(a).get('/v1/auth/me').set(auth(session.token));
    assert.equal('pushTokens' in me.body, false);
  });

  test('nobody can verify themselves or make themselves admin', async () => {
    const a = freshApp();
    const sneaky = { verificationStatus: 'verified', isAdmin: true, verifiedAt: '2026-01-01T00:00:00.000Z' };

    // Not at sign-up…
    const res = await request(a)
      .post('/v1/auth/register')
      .send({ ...ACCOUNT, email: 'biz@example.com', accountType: 'business', businessName: 'X', ...sneaky });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.verificationStatus, 'unverified');
    assert.notEqual(res.body.user.isAdmin, true);

    // …and not through the profile patch.
    await request(a).patch('/v1/auth/me').set(auth(res.body.token)).send(sneaky);
    const me = await request(a).get('/v1/auth/me').set(auth(res.body.token));
    assert.equal(me.body.verificationStatus, 'unverified');
    assert.notEqual(me.body.isAdmin, true);
    assert.equal(me.body.verifiedAt, undefined);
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
