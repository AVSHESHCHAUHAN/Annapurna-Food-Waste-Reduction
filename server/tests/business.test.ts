import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { MemoryDocumentStore } from '../src/services/documents/index.js';
import { MemoryMailer } from '../src/services/email/index.js';
import { startSession } from '../src/services/sessions.js';
import type { AccountType, StoredUser } from '../src/types/index.js';
import { defaultVerificationStatus } from '../src/utils/accounts.js';

/** Business profiles, the directory ("restaurants near me") and the public business page. */
const HERE = { lat: 28.4089, lng: 77.3178 };
const open = { closed: false, open: '10:00', close: '22:30' };

const PROFILE = {
  name: 'Sharma Dhaba',
  type: 'restaurant',
  cuisines: { north_indian: true, chinese: true, thali: false },
  address: 'Shop 4, Sector 15 market',
  landmark: 'Near the main gate',
  area: 'Sector 15',
  city: 'Faridabad',
  state: 'Haryana',
  pin: '121007',
  location: HERE,
  hours: { mon: open, tue: open, wed: open, thu: open, fri: open, sat: { closed: false, open: '18:00', close: '02:00' }, sun: { closed: true } },
  holidays: 'Closed on Diwali',
  phone: '+91 98765 43210',
  whatsapp: '',
  gstin: '27AAPFU0939F1ZV',
  features: { pure_veg: true },
  payments: { upi: true, cash: true },
  zomatoUrl: 'https://www.zomato.com/ncr/sharma-dhaba',
  swiggyUrl: '',
};

async function setup() {
  const repos = createMemoryRepositories();
  const app = createApp(repos, { mailer: new MemoryMailer(), documents: new MemoryDocumentStore(), photos: new MemoryDocumentStore(), authRateLimit: 10_000, emailRateLimit: 10_000 });
  async function account(email: string, accountType: AccountType, extra: Partial<StoredUser> = {}) {
    const user = await repos.users.create({
      name: email.split('@')[0] ?? email,
      email,
      passwordHash: 'x',
      accountType,
      businessName: accountType === 'business' ? 'Old name' : undefined,
      verificationStatus: defaultVerificationStatus(accountType),
      emailVerified: true,
      language: 'en',
      tokenVersion: 0,
      pushTokens: [],
      ...extra,
    });
    const { body } = await startSession({ repos, now: () => new Date() }, user, 'test');
    return { id: user.id, auth: `Bearer ${body.token}` };
  }
  const save = (auth: string, body: Record<string, unknown> = PROFILE) => request(app).put('/v1/business/profile').set('authorization', auth).send(body);
  return { app, repos, account, save };
}

describe('business profile', () => {
  test('a business saves its profile; numbers are tidied, lists come back as lists, the account name follows', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const res = await t.save(biz.auth);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.phone, '9876543210');
    assert.equal(res.body.whatsapp, undefined, 'an empty optional field is left out');
    assert.deepEqual(res.body.cuisines, ['north_indian', 'chinese']);
    assert.deepEqual(res.body.payments, ['upi', 'cash']);
    assert.deepEqual(res.body.hours.sat, { closed: false, open: '18:00', close: '02:00' }, 'past midnight is allowed');
    assert.deepEqual(res.body.hours.sun, { closed: true });
    assert.equal((await t.repos.users.findById(biz.id))?.businessName, 'Sharma Dhaba');
    const own = await request(t.app).get('/v1/business/profile').set('authorization', biz.auth);
    assert.equal(own.body.gstin, '27AAPFU0939F1ZV');
    assert.equal(own.body.address, 'Shop 4, Sector 15 market');
  });

  test('each mistake names its field, so the form can point at it', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business');
    const cases: [Record<string, unknown>, string, string][] = [
      [{ pin: '012345' }, 'pin', 'pin_invalid'],
      [{ phone: '12345' }, 'phone', 'phone_invalid'],
      [{ whatsapp: '555' }, 'whatsapp', 'whatsapp_invalid'],
      [{ gstin: '27AAPFU0939F1ZW' }, 'gstin', 'gstin_invalid'],
      [{ zomatoUrl: 'https://evil.example/zomato.com' }, 'zomatoUrl', 'link_invalid'],
      [{ hours: { ...PROFILE.hours, mon: { closed: false, open: '25:00', close: '22:00' } } }, 'hours.mon', 'hours_invalid'],
      [{ hours: Object.fromEntries(Object.keys(PROFILE.hours).map((d) => [d, { closed: true }])) }, 'hours', 'hours_none_open'],
      [{ payments: {} }, 'payments', 'payments_missing'],
    ];
    for (const [change, field, code] of cases) {
      const res = await t.save(biz.auth, { ...PROFILE, ...change });
      assert.equal(res.status, 400, `${code}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.field, field, code);
      assert.equal(res.body.code, code);
    }
    const swapped = await t.save(biz.auth, { ...PROFILE, location: { lat: HERE.lng, lng: HERE.lat } });
    assert.equal(swapped.status, 400, 'latitude and longitude swapped (outside India)');
    const unknownFlag = await t.save(biz.auth, { ...PROFILE, cuisines: { pizza_hut: true } });
    assert.equal(unknownFlag.status, 400);
  });

  test('only businesses write a profile', async () => {
    const t = await setup();
    for (const type of ['buyer', 'ngo'] as const) {
      const someone = await t.account(`${type}@example.com`, type);
      assert.equal((await t.save(someone.auth)).status, 403);
    }
    assert.equal((await request(t.app).put('/v1/business/profile').send(PROFILE)).status, 401);
  });
});

describe('business directory', () => {
  test('search finds verified businesses nearby by name, area or city; strangers never see private details', async () => {
    const t = await setup();
    const verified = await t.account('a@example.com', 'business', { verificationStatus: 'verified' });
    const pending = await t.account('b@example.com', 'business', { verificationStatus: 'pending' });
    const far = await t.account('c@example.com', 'business', { verificationStatus: 'verified' });
    await t.save(verified.auth);
    await t.save(pending.auth, { ...PROFILE, name: 'Pending Kitchen' });
    await t.save(far.auth, { ...PROFILE, name: 'Far Cafe', location: { lat: HERE.lat + 0.2, lng: HERE.lng } }); // ~22 km north
    const buyer = await t.account('buyer@example.com', 'buyer');
    const search = (q: string, radiusKm = 14) =>
      request(t.app).get('/v1/businesses').query({ lat: HERE.lat, lng: HERE.lng, radiusKm, q }).set('authorization', buyer.auth);

    const all = (await search('')).body.items as { id: string; name: string; verified: boolean; distanceKm: number }[];
    assert.deepEqual(all.map((b) => b.name), ['Sharma Dhaba'], 'not the unverified one, not the one 22 km away');
    assert.equal(all[0]?.verified, true);
    assert.equal(all[0]?.distanceKm, 0);
    const text = JSON.stringify(all);
    for (const secret of ['Shop 4', '9876543210', '27AAPFU0939F1ZV', 'main gate']) assert.equal(text.includes(secret), false, secret);
    assert.equal((await search('dhaba')).body.items.length, 1, 'any case');
    assert.equal((await search('faridabad')).body.items.length, 1, 'by city');
    assert.equal((await search('pizza')).body.items.length, 0);
    assert.equal((await search('.*')).body.items.length, 0, 'typed text is never a pattern');
    assert.equal((await search('', 3)).status, 200);
    assert.equal((await search('', 7)).status, 400, 'only the offered distances');
  });

  test('a business page shows its live food; an unverified business is visible only to itself', async () => {
    const t = await setup();
    const biz = await t.account('a@example.com', 'business', { verificationStatus: 'verified' });
    const pending = await t.account('b@example.com', 'business', { verificationStatus: 'pending' });
    await t.save(biz.auth);
    await t.save(pending.auth);
    const buyer = await t.account('buyer@example.com', 'buyer');
    const page = await request(t.app).get(`/v1/businesses/${biz.id}`).set('authorization', buyer.auth);
    assert.equal(page.status, 200);
    assert.equal(page.body.name, 'Sharma Dhaba');
    assert.deepEqual(page.body.listings, []);
    assert.equal(JSON.stringify(page.body).includes('9876543210'), false);
    assert.equal((await request(t.app).get(`/v1/businesses/${pending.id}`).set('authorization', buyer.auth)).status, 404);
    assert.equal((await request(t.app).get(`/v1/businesses/${pending.id}`).set('authorization', pending.auth)).status, 200);
    assert.equal((await request(t.app).get('/v1/businesses/nope').set('authorization', buyer.auth)).status, 404);
  });

  test('deleting the account removes the profile', async () => {
    const t = await setup();
    const biz = await t.account('a@example.com', 'business', { verificationStatus: 'verified', passwordHash: bcrypt.hashSync('long-enough-1', 4) });
    await t.save(biz.auth);
    const res = await request(t.app).post('/v1/account/delete').set('authorization', biz.auth).send({ password: 'long-enough-1' });
    assert.equal(res.status, 204, JSON.stringify(res.body));
    assert.equal(await t.repos.businesses.findOwn(biz.id), null);
  });
});
