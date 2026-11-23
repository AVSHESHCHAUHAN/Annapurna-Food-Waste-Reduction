import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { connectMongo, createMongoRepositories, disconnectMongo } from '../src/db/mongo/index.js';
import { CodeModel, SessionModel, UserModel } from '../src/db/mongo/models.js';
import { env } from '../src/config/env.js';
import type { Repositories } from '../src/db/repositories.js';
import type { StoredUser } from '../src/types/index.js';

/**
 * The account rules at the repository seam: one-time codes, sessions, and
 * the guarded user updates. Same arrangement as repositories.test.ts — the
 * in-memory store by default, the real database with `npm run test:mongo`
 * (database "resqfood_test", never the app's own).
 */

const USE_MONGO = process.env.ANNAPURNA_TEST_STORE === 'mongo';
const TEST_DB = 'resqfood_test';

const T0 = Date.parse('2026-11-23T10:00:00.000Z');
const at = (seconds: number) => new Date(T0 + seconds * 1000).toISOString();

let repos: Repositories;

async function clearTestDb() {
  assert.equal(mongoose.connection.db?.databaseName, TEST_DB);
  await UserModel.deleteMany({});
  await CodeModel.deleteMany({});
  await SessionModel.deleteMany({});
}

before(async () => {
  if (!USE_MONGO) return;
  if (!env.mongodbUri) throw new Error('test:mongo needs MONGODB_URI in .env');
  await connectMongo(env.mongodbUri, TEST_DB);
  for (const M of [UserModel, CodeModel, SessionModel]) {
    await M.createCollection().catch(() => {});
    await M.createIndexes();
  }
});

beforeEach(async () => {
  if (USE_MONGO) {
    await clearTestDb();
    repos = createMongoRepositories();
  } else {
    repos = createMemoryRepositories();
  }
});

after(async () => {
  if (!USE_MONGO) return;
  await clearTestDb();
  await disconnectMongo();
});

function newUser(email: string, overrides: Partial<StoredUser> = {}) {
  return repos.users.create({
    name: 'Meena',
    email,
    passwordHash: 'hash-1',
    accountType: 'buyer',
    verificationStatus: 'verified',
    emailVerified: false,
    language: 'en',
    tokenVersion: 0,
    pushTokens: [],
    ...overrides,
  });
}

describe('codes', () => {
  test('only the newest code can be tried: issuing voids the earlier one', async () => {
    const u = await newUser('a@example.com');
    const first = await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h1', expiresAt: at(600), nowIso: at(0) });
    const second = await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h2', expiresAt: at(660), nowIso: at(60) });

    const tried = await repos.codes.recordAttempt(u.id, 'verify_email', at(61), 5);
    assert.equal(tried?.id, second.id);
    assert.equal(await repos.codes.consume(u.id, first.id, at(62)), false);
  });

  test('attempts stop at the maximum, even for the right code', async () => {
    const u = await newUser('a@example.com');
    await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(600), nowIso: at(0) });
    for (let i = 1; i <= 5; i += 1) {
      const attempt = await repos.codes.recordAttempt(u.id, 'verify_email', at(i), 5);
      assert.equal(attempt?.attempts, i);
    }
    assert.equal(await repos.codes.recordAttempt(u.id, 'verify_email', at(6), 5), null);
  });

  test('parallel guesses get no more than the maximum between them', async () => {
    const u = await newUser('a@example.com');
    await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(600), nowIso: at(0) });
    const results = await Promise.all(
      Array.from({ length: 20 }, () => repos.codes.recordAttempt(u.id, 'verify_email', at(1), 5))
    );
    assert.equal(results.filter(Boolean).length, 5);
  });

  test('an expired code cannot be tried', async () => {
    const u = await newUser('a@example.com');
    await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(600), nowIso: at(0) });
    assert.equal(await repos.codes.recordAttempt(u.id, 'verify_email', at(600), 5), null);
  });

  test('a code is consumed exactly once, and only by its own user', async () => {
    const u = await newUser('a@example.com');
    const other = await newUser('b@example.com');
    const code = await repos.codes.issue({ userId: u.id, purpose: 'reset_password', codeHash: 'h', expiresAt: at(600), nowIso: at(0) });

    assert.equal(await repos.codes.consume(other.id, code.id, at(1)), false);
    const both = await Promise.all([repos.codes.consume(u.id, code.id, at(1)), repos.codes.consume(u.id, code.id, at(1))]);
    assert.deepEqual(both.sort(), [false, true]);
  });

  test('codes for one purpose cannot be tried as another, or by another user', async () => {
    const u = await newUser('a@example.com');
    const other = await newUser('b@example.com');
    await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(600), nowIso: at(0) });
    assert.equal(await repos.codes.recordAttempt(u.id, 'reset_password', at(1), 5), null);
    assert.equal(await repos.codes.recordAttempt(other.id, 'verify_email', at(1), 5), null);
  });

  test('countIssuedSince counts this user and purpose only', async () => {
    const u = await newUser('a@example.com');
    const other = await newUser('b@example.com');
    await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(600), nowIso: at(0) });
    await repos.codes.issue({ userId: u.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(700), nowIso: at(100) });
    await repos.codes.issue({ userId: other.id, purpose: 'verify_email', codeHash: 'h', expiresAt: at(600), nowIso: at(100) });
    assert.equal(await repos.codes.countIssuedSince(u.id, 'verify_email', at(50)), 1);
    assert.equal(await repos.codes.countIssuedSince(u.id, 'verify_email', at(0)), 2);
    assert.equal(await repos.codes.countIssuedSince(u.id, 'reset_password', at(0)), 0);
  });
});

describe('sessions', () => {
  test('rotation is compare-and-swap: the same old token rotates once', async () => {
    const u = await newUser('a@example.com');
    await repos.sessions.create({ userId: u.id, refreshHash: 'r1', expiresAt: at(86_400), nowIso: at(0) });

    const results = await Promise.all([
      repos.sessions.rotate('r1', 'r2a', at(10), at(86_410)),
      repos.sessions.rotate('r1', 'r2b', at(10), at(86_410)),
    ]);
    assert.equal(results.filter(Boolean).length, 1);

    const replay = await repos.sessions.findByPreviousHash('r1');
    assert.ok(replay);
    assert.equal(replay.previousHash, 'r1');
  });

  test('a revoked or expired session does not rotate', async () => {
    const u = await newUser('a@example.com');
    const s = await repos.sessions.create({ userId: u.id, refreshHash: 'r1', expiresAt: at(100), nowIso: at(0) });
    await repos.sessions.create({ userId: u.id, refreshHash: 'x1', expiresAt: at(100), nowIso: at(0) });

    await repos.sessions.revoke(u.id, s.id, at(1));
    assert.equal(await repos.sessions.rotate('r1', 'r2', at(2), at(200)), null);
    assert.equal(await repos.sessions.rotate('x1', 'x2', at(100), at(200)), null);
  });

  test('one user cannot revoke another user\'s session by id', async () => {
    const u = await newUser('a@example.com');
    const other = await newUser('b@example.com');
    const s = await repos.sessions.create({ userId: u.id, refreshHash: 'r1', expiresAt: at(100), nowIso: at(0) });
    await repos.sessions.revoke(other.id, s.id, at(1));
    assert.ok(await repos.sessions.rotate('r1', 'r2', at(2), at(200)));
  });

  test('revokeAllForUser ends every live session of that user only', async () => {
    const u = await newUser('a@example.com');
    const other = await newUser('b@example.com');
    await repos.sessions.create({ userId: u.id, refreshHash: 'a1', expiresAt: at(100), nowIso: at(0) });
    await repos.sessions.create({ userId: u.id, refreshHash: 'a2', expiresAt: at(100), nowIso: at(0) });
    await repos.sessions.create({ userId: other.id, refreshHash: 'b1', expiresAt: at(100), nowIso: at(0) });

    assert.equal(await repos.sessions.revokeAllForUser(u.id, at(1)), 2);
    assert.equal(await repos.sessions.rotate('a1', 'a1x', at(2), at(200)), null);
    assert.ok(await repos.sessions.rotate('b1', 'b1x', at(2), at(200)));
  });
});

describe('accounts saved by the first app', () => {
  // Only the real database can hold a record the schema no longer allows.
  test('a stored "consumer" reads as a buyer', { skip: !USE_MONGO }, async () => {
    await UserModel.collection.insertOne({
      name: 'Old',
      email: 'old@example.com',
      passwordHash: null,
      accountType: 'consumer',
      createdAt: new Date(),
    });
    const user = await repos.users.findByEmail('old@example.com');
    assert.equal(user?.accountType, 'buyer');
    assert.equal(user?.verificationStatus, 'verified');
    assert.equal(user?.emailVerified, false);
  });
});

describe('admin flag', () => {
  test('setAdmin sets and clears the flag, and only on that account', async () => {
    const u = await newUser('a@example.com', { emailVerified: true });
    const other = await newUser('b@example.com', { emailVerified: true });
    assert.equal((await repos.users.setAdmin(u.id, true))?.isAdmin, true);
    assert.notEqual((await repos.users.findById(other.id))?.isAdmin, true);
    assert.notEqual((await repos.users.setAdmin(u.id, false))?.isAdmin, true);
  });
});

describe('guarded user updates', () => {
  test('a verified account can never be overwritten by a new sign-up', async () => {
    const u = await newUser('a@example.com', { emailVerified: true });
    const replaced = await repos.users.replaceUnverified(u.id, {
      name: 'Intruder',
      passwordHash: 'intruder-hash',
      accountType: 'buyer',
      language: 'en',
      verificationStatus: 'verified',
    });
    assert.equal(replaced, null);
    assert.equal((await repos.users.findById(u.id))?.passwordHash, 'hash-1');
  });

  test('an unverified account is replaced, including clearing fields the new sign-up left out', async () => {
    const u = await newUser('a@example.com', { businessName: 'Old Name', accountType: 'business', verificationStatus: 'unverified' });
    const replaced = await repos.users.replaceUnverified(u.id, {
      name: 'Real Owner',
      passwordHash: 'owner-hash',
      accountType: 'buyer',
      language: 'hi',
      verificationStatus: 'verified',
    });
    assert.equal(replaced?.passwordHash, 'owner-hash');
    assert.equal(replaced?.businessName, undefined);
    assert.equal(replaced?.language, 'hi');
  });

  test('setPassword verifies the email and bumps the token version', async () => {
    const u = await newUser('a@example.com');
    const updated = await repos.users.setPassword(u.id, 'new-hash');
    assert.equal(updated?.passwordHash, 'new-hash');
    assert.equal(updated?.emailVerified, true);
    assert.equal(updated?.tokenVersion, 1);
  });

  test('Google verification clears a password chosen before the address was proved', async () => {
    const unverified = await newUser('a@example.com', { passwordHash: 'squatter-hash' });
    const verified = await newUser('b@example.com', { emailVerified: true, passwordHash: 'owner-hash' });

    const a = await repos.users.verifyViaGoogle(unverified.id);
    assert.equal(a?.emailVerified, true);
    assert.equal(a?.passwordHash, null);
    assert.equal(a?.tokenVersion, 1);

    const b = await repos.users.verifyViaGoogle(verified.id);
    assert.equal(b?.passwordHash, 'owner-hash');
    assert.equal(b?.tokenVersion, 0);
  });
});
