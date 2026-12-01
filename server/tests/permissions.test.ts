import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { check, PERMISSIONS, type Action, type Subject } from '../src/config/permissions.js';
import { requirePermission } from '../src/middleware/permissions.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { setAdminByEmail } from '../src/services/admin.js';
import type { StoredUser } from '../src/types/index.js';

/**
 * Who may do what (docs/PLAN.md §1, §3). Every cell of the table is
 * asserted, so a change to the rules has to change this file too.
 */

const person = (overrides: Partial<Subject> = {}): Subject => ({
  accountType: 'buyer',
  verificationStatus: 'verified',
  emailVerified: true,
  ...overrides,
});

const BUYER = person();
const BUSINESS = person({ accountType: 'business', fssaiNumber: '12345678901234' });
const BUSINESS_NO_FSSAI = person({ accountType: 'business' });
const BUSINESS_PENDING = person({ accountType: 'business', verificationStatus: 'pending', fssaiNumber: '12345678901234' });
const NGO = person({ accountType: 'ngo' });
const NGO_UNVERIFIED = person({ accountType: 'ngo', verificationStatus: 'unverified' });
const ADMIN = person({ isAdmin: true });

const ALLOWED: Record<Action, Subject[]> = {
  post_donation: [BUSINESS, BUSINESS_NO_FSSAI],
  post_sale: [BUSINESS],
  post_home_donation: [BUYER, ADMIN],
  upload_food_photo: [BUYER, BUSINESS, BUSINESS_NO_FSSAI, BUSINESS_PENDING, ADMIN],
  claim_donation: [NGO],
  buy_sale: [BUYER, NGO, NGO_UNVERIFIED, ADMIN],
  get_food_alerts: [BUYER, NGO, NGO_UNVERIFIED, ADMIN],
  edit_business_profile: [BUSINESS, BUSINESS_NO_FSSAI, BUSINESS_PENDING],
  get_recipes: [BUYER, BUSINESS, BUSINESS_NO_FSSAI, BUSINESS_PENDING, NGO, NGO_UNVERIFIED, ADMIN],
  review_accounts: [ADMIN],
};

const EVERYONE = { BUYER, BUSINESS, BUSINESS_NO_FSSAI, BUSINESS_PENDING, NGO, NGO_UNVERIFIED, ADMIN };

describe('permission table', () => {
  test('every action has a rule', () => {
    assert.deepEqual(Object.keys(PERMISSIONS).sort(), Object.keys(ALLOWED).sort());
  });

  for (const action of Object.keys(ALLOWED) as Action[]) {
    for (const [name, subject] of Object.entries(EVERYONE)) {
      const expected = ALLOWED[action].includes(subject);
      test(`${action}: ${name} ${expected ? 'may' : 'may not'}`, () => {
        assert.equal(check(subject, action).ok, expected);
      });
    }
  }

  test('the reason is specific, so the app can say what to do next', () => {
    assert.deepEqual(check(BUYER, 'post_donation'), { ok: false, reason: 'wrong_role' });
    assert.deepEqual(check(BUSINESS_PENDING, 'post_donation'), { ok: false, reason: 'not_verified' });
    assert.deepEqual(check(BUSINESS_NO_FSSAI, 'post_sale'), { ok: false, reason: 'no_fssai' });
    assert.deepEqual(check(NGO_UNVERIFIED, 'claim_donation'), { ok: false, reason: 'not_verified' });
    assert.deepEqual(check(NGO, 'review_accounts'), { ok: false, reason: 'not_admin' });
  });

  test('nobody may do anything without a verified email or an account', () => {
    for (const action of Object.keys(ALLOWED) as Action[]) {
      assert.deepEqual(check(person({ ...ADMIN, ...BUSINESS, emailVerified: false }), action), { ok: false, reason: 'not_signed_in' });
      assert.deepEqual(check(null, action), { ok: false, reason: 'not_signed_in' });
    }
  });

  test('an FSSAI number must be 14 digits to count', () => {
    assert.equal(check(person({ accountType: 'business', fssaiNumber: '1234' }), 'post_sale').ok, false);
    assert.equal(check(person({ accountType: 'business', fssaiNumber: '1234567890123x' }), 'post_sale').ok, false);
  });
});

describe('requirePermission (server-side guard)', () => {
  /** A tiny app: the header says who is signed in, the route needs a permission. */
  function guarded(action: Action) {
    const app = express();
    app.use((req, _res, next) => {
      const who = req.get('x-test-user') as keyof typeof EVERYONE | undefined;
      if (who) req.user = { ...(EVERYONE[who] as StoredUser) };
      next();
    });
    app.post('/x', requirePermission(action), (_req, res) => {
      res.json({ done: true });
    });
    app.use(errorHandler);
    return app;
  }

  test('allows the right people', async () => {
    const res = await request(guarded('claim_donation')).post('/x').set('x-test-user', 'NGO');
    assert.equal(res.status, 200);
  });

  test('refuses with 403 and a machine-readable code', async () => {
    const res = await request(guarded('claim_donation')).post('/x').set('x-test-user', 'NGO_UNVERIFIED');
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'not_verified');
    const buyer = await request(guarded('post_sale')).post('/x').set('x-test-user', 'BUYER');
    assert.equal(buyer.body.code, 'wrong_role');
  });

  test('nobody signed in is 401, not 403', async () => {
    const res = await request(guarded('buy_sale')).post('/x');
    assert.equal(res.status, 401);
  });
});

describe('admin:grant', () => {
  async function withUser(overrides: Partial<StoredUser>) {
    const repos = createMemoryRepositories();
    await repos.users.create({
      name: 'Meena',
      email: 'meena@example.com',
      passwordHash: 'x',
      accountType: 'ngo',
      verificationStatus: 'verified',
      emailVerified: true,
      language: 'en',
      tokenVersion: 0,
      pushTokens: [],
      ...overrides,
    });
    return repos;
  }

  test('grants and revokes, and the permission follows', async () => {
    const repos = await withUser({});
    assert.equal(await setAdminByEmail(repos, 'meena@example.com', true), 'granted');
    const admin = await repos.users.findByEmail('meena@example.com');
    assert.equal(check(admin, 'review_accounts').ok, true);

    assert.equal(await setAdminByEmail(repos, 'meena@example.com', true), 'unchanged');
    assert.equal(await setAdminByEmail(repos, 'MEENA@example.com', false), 'revoked');
    const plain = await repos.users.findByEmail('meena@example.com');
    assert.equal(check(plain, 'review_accounts').ok, false);
  });

  test('refuses an account that has not verified its email, and an unknown one', async () => {
    const repos = await withUser({ emailVerified: false });
    assert.equal(await setAdminByEmail(repos, 'meena@example.com', true), 'unverified');
    assert.equal(await setAdminByEmail(repos, 'nobody@example.com', true), 'not_found');
    assert.notEqual((await repos.users.findByEmail('meena@example.com'))?.isAdmin, true);
  });
});

describe('ADMIN_EMAILS (the live server has no other way in)', () => {
  test('grants verified accounts on the list, refuses unverified ones, logs addresses masked', async () => {
    const { applyAdminEmails } = await import('../src/services/admin.js');
    const repos = createMemoryRepositories();
    const base = { passwordHash: 'x', accountType: 'buyer' as const, verificationStatus: 'verified' as const, language: 'en' as const, tokenVersion: 0, pushTokens: [] };
    await repos.users.create({ ...base, name: 'A', email: 'a@example.com', emailVerified: true });
    await repos.users.create({ ...base, name: 'B', email: 'b@example.com', emailVerified: false });
    const lines: string[] = [];
    const results = await applyAdminEmails(repos, ['a@example.com', 'b@example.com', 'c@example.com'], { log: (l: string) => lines.push(l) });
    assert.deepEqual(results, { 'a@example.com': 'granted', 'b@example.com': 'unverified', 'c@example.com': 'not_found' });
    assert.equal((await repos.users.findByEmail('a@example.com'))?.isAdmin, true);
    assert.equal((await repos.users.findByEmail('b@example.com'))?.isAdmin, undefined);
    assert.doesNotMatch(lines.join('\n'), /a@example\.com/);
  });
});
