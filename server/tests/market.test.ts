import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { MemoryDocumentStore } from '../src/services/documents/index.js';
import { MemoryMailer } from '../src/services/email/index.js';
import { sweepExpiredClaims } from '../src/services/market.js';
import { lastSixMonths, monthStartIso } from '../src/routes/impact.js';
import { startSession } from '../src/services/sessions.js';
import type { AccountType, StoredUser } from '../src/types/index.js';
import { defaultVerificationStatus } from '../src/utils/accounts.js';

/**
 * Posting and claiming food against the real routes (memory store).
 * The atomic reserve / release rules are covered at the storage seam in
 * repositories.test.ts; this proves the routes use them correctly.
 */
const HERE = { lat: 28.4089, lng: 77.3178 };
/** About 6 km north. */
const SIX_KM_NORTH = { lat: 28.4089 + 0.054, lng: 77.3178 };
const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString('base64')}`;
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

async function setup() {
  const repos = createMemoryRepositories();
  const app = createApp(repos, { mailer: new MemoryMailer(), documents: new MemoryDocumentStore(), photos: new MemoryDocumentStore(), authRateLimit: 10_000, emailRateLimit: 10_000 });
  const now = () => new Date();
  async function account(email: string, accountType: AccountType, extra: Partial<StoredUser> = {}) {
    const user = await repos.users.create({
      name: email.split('@')[0] ?? email,
      email,
      passwordHash: 'x',
      accountType,
      businessName: accountType === 'business' ? 'Sharma Dhaba' : undefined,
      verificationStatus: defaultVerificationStatus(accountType),
      emailVerified: true,
      language: 'en',
      tokenVersion: 0,
      pushTokens: [],
      ...extra,
    });
    const { body } = await startSession({ repos, now }, user, 'test');
    return { id: user.id, auth: `Bearer ${body.token}` };
  }
  const biz = await account('biz@example.com', 'business', { verificationStatus: 'verified', fssaiNumber: '12345678901234', phone: '+91 98765 43210' });
  const ngo = await account('ngo@example.com', 'ngo', { verificationStatus: 'verified' });
  const buyer = await account('buyer@example.com', 'buyer');

  async function photo(auth = biz.auth) {
    return request(app).post('/v1/media/photo').set('authorization', auth).send({ image: PNG });
  }
  async function post(overrides: Record<string, unknown> = {}, auth = biz.auth) {
    const url = (await photo()).body.url;
    return request(app)
      .post('/v1/listings')
      .set('authorization', auth)
      .send({
        kind: 'donation',
        title: 'Dal and rice',
        foodType: 'veg',
        allergens: ['dairy'],
        temperature: 'hot',
        packed: false,
        quantity: 10,
        price: 0,
        cookedAt: inHours(-1),
        availableUntil: inHours(4),
        pickupUntil: inHours(3),
        area: 'Sector 15',
        address: 'Shop 4, Sector 15 market',
        location: HERE,
        photos: [url],
        ...overrides,
      });
  }
  const claim = (auth: string, listingId: string, quantity: number) => request(app).post('/v1/claims').set('authorization', auth).send({ listingId, quantity });
  return { app, repos, account, biz, ngo, buyer, photo, post, claim };
}

describe('photos', () => {
  test('a business uploads a photo; anyone can load it, cached, from the same site', async () => {
    const t = await setup();
    const up = await t.photo();
    assert.equal(up.status, 201, JSON.stringify(up.body));
    assert.match(up.body.url, /^\/v1\/media\/photos\/[0-9a-f-]{36}\.png$/);
    const get = await request(t.app).get(up.body.url);
    assert.equal(get.status, 200);
    assert.equal(get.headers['content-type'], 'image/png');
    assert.match(get.headers['cache-control'] ?? '', /immutable/);
    assert.equal(get.headers['cross-origin-resource-policy'], 'same-site');
  });

  test('businesses and households upload (NGOs do not), only real images, and names cannot be guessed into other files', async () => {
    const t = await setup();
    assert.equal((await t.photo(t.ngo.auth)).status, 403);
    assert.equal((await t.photo(t.buyer.auth)).status, 201, 'a household photographs its packs');
    const pdf = await request(t.app).post('/v1/media/photo').set('authorization', t.biz.auth).send({ image: `data:image/png;base64,${Buffer.from('%PDF-1.4').toString('base64')}` });
    assert.equal(pdf.status, 400);
    assert.equal((await request(t.app).get('/v1/media/photos/..%2F..%2Fsecret')).status, 404);
  });
});

describe('posting food', () => {
  test('a verified business posts a donation; the exact address is never in the listing', async () => {
    const t = await setup();
    const res = await t.post();
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.remainingQuantity, 10);
    assert.equal(res.body.foodType, 'veg');
    assert.deepEqual(res.body.allergens, ['dairy']);
    assert.equal(JSON.stringify(res.body).includes('Shop 4'), false);
    const read = await request(t.app).get(`/v1/listings/${res.body.id}`).set('authorization', t.ngo.auth);
    assert.equal(JSON.stringify(read.body).includes('Shop 4'), false);
  });

  test('unverified businesses, sales without FSSAI and everyone else are refused with a reason', async () => {
    const t = await setup();
    const fresh = await t.account('new@example.com', 'business');
    const unverified = await t.post({}, fresh.auth);
    assert.equal(unverified.status, 403);
    assert.equal(unverified.body.code, 'not_verified');
    const noFssai = await t.account('nofssai@example.com', 'business', { verificationStatus: 'verified' });
    const sale = await t.post({ kind: 'sale', price: 50, originalPrice: 100 }, noFssai.auth);
    assert.equal(sale.status, 403);
    assert.equal(sale.body.code, 'no_fssai');
    const byNgo = await t.post({}, t.ngo.auth);
    assert.equal(byNgo.status, 403);
  });

  test('food rules: photos must be ours, 24 h after cooking at most, pickup before safe-until, 40% off for sales', async () => {
    const t = await setup();
    assert.equal((await t.post({ photos: [PNG] })).body.field, 'photos', 'no data URIs (rule 11)');
    assert.equal((await t.post({ photos: [] })).body.field, 'photos');
    assert.equal((await t.post({ cookedAt: inHours(-21), availableUntil: inHours(4) })).body.field, 'availableUntil');
    assert.equal((await t.post({ availableUntil: inHours(-0.1) })).body.field, 'availableUntil');
    assert.equal((await t.post({ pickupUntil: inHours(5) })).body.field, 'pickupUntil');
    assert.equal((await t.post({ kind: 'sale', price: 70, originalPrice: 100 })).body.field, 'price');
    assert.equal((await t.post({ kind: 'sale', price: 60, originalPrice: 100 })).status, 201);
    assert.equal((await t.post({ allergens: ['nuts', 'nuts'] })).body.field, 'allergens');
  });
});

describe('finding food', () => {
  test('the pickup point must be in India: swapped latitude/longitude or a missing point are refused', async () => {
    const t = await setup();
    assert.equal((await t.post({ location: { lat: 77.3178, lng: 28.4089 } })).status, 400, 'swapped');
    assert.equal((await t.post({ location: { lat: 51.5, lng: -0.12 } })).status, 400, 'London');
    assert.equal((await t.post({ location: undefined })).status, 400, 'missing');
    assert.equal((await t.post({ location: { lat: 28.4089, lng: 77.3178 } })).status, 201);
  });

  test('nearest first within the radius; a far listing is excluded, not just sorted (3 km vs 8 km)', async () => {
    const t = await setup();
    await t.post({ title: 'Near', location: HERE });
    await t.post({ title: 'Six km away', location: SIX_KM_NORTH });
    const near = await request(t.app).get(`/v1/listings?lat=${HERE.lat}&lng=${HERE.lng}&radiusKm=3`).set('authorization', t.ngo.auth);
    assert.deepEqual(near.body.items.map((l: { title: string }) => l.title), ['Near']);
    const wide = await request(t.app).get(`/v1/listings?lat=${HERE.lat}&lng=${HERE.lng}&radiusKm=8`).set('authorization', t.ngo.auth);
    assert.deepEqual(wide.body.items.map((l: { title: string }) => l.title), ['Near', 'Six km away']);
    assert.ok(wide.body.items[1].distanceKm > 5.5 && wide.body.items[1].distanceKm < 6.5);
    const bad = await request(t.app).get(`/v1/listings?lat=${HERE.lat}&lng=${HERE.lng}&radiusKm=20`).set('authorization', t.ngo.auth);
    assert.equal(bad.status, 400, 'never more than 14 km');
  });
});

describe('the pickup point stays private until a reservation', () => {
  test('others see the point rounded to about 1 km and distance to 100 m; the owner sees it exact', async () => {
    const t = await setup();
    const exact = { lat: 28.40893, lng: 77.31784 };
    const posted = (await t.post({ location: exact })).body;
    const query = `lat=${HERE.lat + 0.0123}&lng=${HERE.lng}&radiusKm=8`;
    const near = (await request(t.app).get(`/v1/listings?${query}`).set('authorization', t.ngo.auth)).body.items[0];
    assert.deepEqual(near.location, { lat: 28.41, lng: 77.32 });
    assert.equal(near.distanceKm, Math.round(near.distanceKm * 10) / 10);
    assert.equal(near.pickupAddress, undefined);
    const one = (await request(t.app).get(`/v1/listings/${posted.id}?${query}`).set('authorization', t.buyer.auth)).body;
    assert.deepEqual(one.location, { lat: 28.41, lng: 77.32 });
    const mine = (await request(t.app).get(`/v1/listings/${posted.id}`).set('authorization', t.biz.auth)).body;
    assert.deepEqual(mine.location, exact);
    // The claimant gets the exact point with the claim, for directions.
    const claim = (await t.claim(t.ngo.auth, posted.id, 1)).body;
    assert.deepEqual(claim.pickupLocation, exact);
  });
});

describe('claiming and handing over', () => {
  test('a verified NGO claims a donation: accepted at once, with a 4-digit code and the private address', async () => {
    const t = await setup();
    const listing = (await t.post()).body;
    const res = await t.claim(t.ngo.auth, listing.id, 4);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.status, 'accepted');
    assert.match(res.body.pickupCode, /^\d{4}$/);
    assert.equal(res.body.pickupAddress, 'Shop 4, Sector 15 market');
    assert.equal((await t.repos.listings.findById(listing.id))?.remainingQuantity, 6);
  });

  test('buyers cannot take donations, unverified NGOs wait for verification, nobody claims their own food', async () => {
    const t = await setup();
    const listing = (await t.post()).body;
    assert.equal((await t.claim(t.buyer.auth, listing.id, 1)).body.code, 'wrong_role');
    const fresh = await t.account('newngo@example.com', 'ngo');
    assert.equal((await t.claim(fresh.auth, listing.id, 1)).body.code, 'not_verified');
    assert.equal((await t.claim(t.biz.auth, listing.id, 1)).status, 403);
  });

  test('a buyer reserves a sale and pays the listed price at pickup; the order remembers the original price (for "you saved")', async () => {
    const t = await setup();
    const listing = (await t.post({ kind: 'sale', price: 60, originalPrice: 150 })).body;
    const res = await t.claim(t.buyer.auth, listing.id, 3);
    assert.equal(res.status, 201);
    assert.equal(res.body.total, 180);
    assert.equal(res.body.originalTotal, 450);
    const mine = await request(t.app).get('/v1/claims/mine').set('authorization', t.buyer.auth);
    assert.equal(mine.body.items[0].originalTotal, 450);
  });

  test('more than is left: 409; a second open claim: 409 and the stock goes back', async () => {
    const t = await setup();
    const listing = (await t.post({ quantity: 5 })).body;
    assert.equal((await t.claim(t.ngo.auth, listing.id, 6)).body.code, 'not_enough_left');
    assert.equal((await t.claim(t.ngo.auth, listing.id, 2)).status, 201);
    const again = await t.claim(t.ngo.auth, listing.id, 1);
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'already_claimed');
    assert.equal((await t.repos.listings.findById(listing.id))?.remainingQuantity, 3, 'the failed claim gave its stock back');
  });

  test('two NGOs race for the last servings: exactly one wins', async () => {
    const t = await setup();
    const other = await t.account('ngo2@example.com', 'ngo', { verificationStatus: 'verified' });
    const listing = (await t.post({ quantity: 3 })).body;
    const results = await Promise.all([t.claim(t.ngo.auth, listing.id, 3), t.claim(other.auth, listing.id, 3)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  });

  test('the business never sees the code; the right code completes the handover, a wrong one does not', async () => {
    const t = await setup();
    const listing = (await t.post()).body;
    const made = (await t.claim(t.ngo.auth, listing.id, 2)).body;
    const incoming = await request(t.app).get('/v1/claims/incoming').set('authorization', t.biz.auth);
    assert.equal(incoming.body.items.length, 1);
    assert.equal(incoming.body.items[0].pickupCode, undefined);
    const wrongCode = made.pickupCode === '0000' ? '1111' : '0000';
    const wrong = await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: wrongCode });
    assert.equal(wrong.body.code, 'code_wrong');
    const notOwner = await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.buyer.auth).send({ code: made.pickupCode });
    assert.equal(notOwner.status, 400, 'only the business can confirm');
    const right = await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: made.pickupCode });
    assert.equal(right.status, 200);
    assert.equal(right.body.status, 'collected');
    assert.equal(right.body.pickupCode, undefined);
  });

  test('cancelling gives the stock back exactly once', async () => {
    const t = await setup();
    const listing = (await t.post({ quantity: 5 })).body;
    const made = (await t.claim(t.ngo.auth, listing.id, 5)).body;
    assert.equal((await t.repos.listings.findById(listing.id))?.status, 'reserved');
    const first = await request(t.app).post(`/v1/claims/${made.id}/cancel`).set('authorization', t.ngo.auth);
    assert.equal(first.status, 200);
    const second = await request(t.app).post(`/v1/claims/${made.id}/cancel`).set('authorization', t.ngo.auth);
    assert.equal(second.status, 409);
    const after = await t.repos.listings.findById(listing.id);
    assert.equal(after?.remainingQuantity, 5);
    assert.equal(after?.status, 'active');
    const mine = await request(t.app).get('/v1/claims/mine').set('authorization', t.ngo.auth);
    assert.equal(mine.body.items[0].status, 'cancelled');
  });

  test('a business withdraws a listing: every open reservation on it is cancelled, nobody travels for nothing', async () => {
    const t = await setup();
    const listing = (await t.post({ quantity: 6 })).body;
    const reserved = (await t.claim(t.ngo.auth, listing.id, 2)).body;
    const other = (await t.post({ quantity: 3 })).body;
    const untouched = (await t.claim(t.ngo.auth, other.id, 1)).body;
    const res = await request(t.app).post(`/v1/listings/${listing.id}/cancel`).set('authorization', t.biz.auth);
    assert.equal(res.status, 200);
    const mine = (await request(t.app).get('/v1/claims/mine').set('authorization', t.ngo.auth)).body.items as { id: string; status: string }[];
    assert.equal(mine.find((c) => c.id === reserved.id)?.status, 'cancelled');
    assert.equal(mine.find((c) => c.id === untouched.id)?.status, 'accepted', 'other listings keep their reservations');
    const stranger = await request(t.app).post(`/v1/listings/${other.id}/cancel`).set('authorization', t.ngo.auth);
    assert.equal(stranger.status, 404, 'only the owner can withdraw');
  });

  test('no-shows: past the pickup time, the reservation is cancelled and its servings come back, exactly once', async () => {
    const t = await setup();
    const listing = (await t.post({ quantity: 6 })).body;
    const noShow = (await t.claim(t.ngo.auth, listing.id, 4)).body;
    assert.equal((await t.repos.listings.findById(listing.id))?.remainingQuantity, 2);

    assert.equal(await sweepExpiredClaims({ repos: t.repos, now: () => new Date() }), 0, 'not before the deadline');
    const later = () => new Date(Date.parse(noShow.pickupUntil) + 60_000);
    const sweeps = await Promise.all([sweepExpiredClaims({ repos: t.repos, now: later }), sweepExpiredClaims({ repos: t.repos, now: later })]);
    assert.equal(sweeps[0] + sweeps[1], 1, 'two sweeps at once release it once');
    assert.equal((await t.repos.listings.findById(listing.id))?.remainingQuantity, 6);
    const mine = await request(t.app).get('/v1/claims/mine').set('authorization', t.ngo.auth);
    assert.equal(mine.body.items[0].status, 'cancelled');
    assert.equal(await sweepExpiredClaims({ repos: t.repos, now: later }), 0, 'nothing left to sweep');
  });
});

describe('deleting an account', () => {
  const PASSWORD = 'right-password-1';
  const hash = bcrypt.hashSync(PASSWORD, 4);

  test('wrong password: nothing happens; right password: reservations released, name and phone gone, can never sign in again', async () => {
    const t = await setup();
    const leaving = await t.account('leaving@example.com', 'buyer', { passwordHash: hash, name: 'Leaving Person', phone: '+919876543210' });
    const listing = (await t.post({ kind: 'sale', price: 60, originalPrice: 100, quantity: 3 })).body;
    const reserved = (await t.claim(leaving.auth, listing.id, 2)).body;

    const wrong = await request(t.app).post('/v1/account/delete').set('authorization', leaving.auth).send({ password: 'not-it' });
    assert.equal(wrong.status, 401);
    assert.equal((await t.repos.users.findById(leaving.id))?.name, 'Leaving Person');

    const done = await request(t.app).post('/v1/account/delete').set('authorization', leaving.auth).send({ password: PASSWORD });
    assert.equal(done.status, 204);

    assert.equal((await t.repos.listings.findById(listing.id))?.remainingQuantity, 3, 'servings given back');
    const incoming = (await request(t.app).get('/v1/claims/incoming').set('authorization', t.biz.auth)).body.items as { id: string; status: string; claimantName: string }[];
    const seen = incoming.find((c) => c.id === reserved.id);
    assert.equal(seen?.status, 'cancelled');
    assert.equal(seen?.claimantName, 'Deleted account');

    const erased = await t.repos.users.findById(leaving.id);
    assert.equal(erased?.name, 'Deleted account');
    assert.equal(erased?.phone, undefined);
    assert.equal(erased?.passwordHash, null);
    assert.equal(await t.repos.users.findByEmail('leaving@example.com'), null, 'the address is free again');
    assert.equal((await request(t.app).get('/v1/auth/me').set('authorization', leaving.auth)).status, 401, 'old token dead');
    const login = await request(t.app).post('/v1/auth/login').send({ email: 'leaving@example.com', password: PASSWORD });
    assert.equal(login.status, 401);
    // Nobody can take over the erased record (old orders point at it) by signing up with its address.
    assert.equal(await t.repos.users.replaceUnverified(leaving.id, { name: 'Intruder', passwordHash: 'x', accountType: 'buyer', language: 'en', verificationStatus: 'unverified' }), null);
    assert.equal(await t.repos.users.verifyViaGoogle(leaving.id), null);
  });

  test('a business deletes its account: its listings go and reservations on them are cancelled', async () => {
    const t = await setup();
    const owner = await t.account('owner@example.com', 'business', { passwordHash: hash, verificationStatus: 'verified', fssaiNumber: '12345678901234' });
    const listing = (await t.post({ quantity: 4 }, owner.auth)).body;
    const reserved = (await t.claim(t.ngo.auth, listing.id, 2)).body;
    assert.equal((await request(t.app).post('/v1/account/delete').set('authorization', owner.auth).send({ password: PASSWORD })).status, 204);
    assert.equal(await t.repos.listings.findById(listing.id), null);
    const mine = (await request(t.app).get('/v1/claims/mine').set('authorization', t.ngo.auth)).body.items as { id: string; status: string; ownerName: string }[];
    assert.equal(mine.find((c) => c.id === reserved.id)?.status, 'cancelled');
    assert.equal(mine.find((c) => c.id === reserved.id)?.ownerName, 'Deleted account');
  });
});

describe('impact', () => {
  test('a handover stores its kg; the public totals and each side\'s own figures follow, nothing personal', async () => {
    const t = await setup();
    const empty = await request(t.app).get('/v1/impact');
    assert.equal(empty.status, 200, 'public: no sign-in needed');
    assert.match(empty.headers['cache-control'] ?? '', /max-age=60\b/);
    assert.equal(empty.body.kgSaved, 0);
    assert.equal(empty.body.verifiedDonors, 1);
    assert.equal(empty.body.verifiedNgos, 1);
    assert.equal(empty.body.byMonth.length, 6);

    const listing = (await t.post()).body;
    const made = (await t.claim(t.ngo.auth, listing.id, 5)).body;
    await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: made.pickupCode });
    assert.equal((await t.repos.claims.findFor(t.ngo.id, made.id))?.quantityKg, 2, '5 servings x 0.4 kg');

    const after = (await request(t.app).get('/v1/impact')).body;
    assert.equal(after.kgSaved, 2);
    assert.equal(after.mealsServed, 5);
    assert.equal(after.co2AvoidedKg, 5, '2 kg x 2.5');
    assert.equal(after.pickups, 1);
    assert.equal(after.byMonth.at(-1).kg, 2, 'this month');
    assert.deepEqual(after.formula, { kgPerMeal: 0.4, co2KgPerKgFood: 2.5 });
    assert.equal(/biz@|ngo@|Sharma|Dal and rice/.test(JSON.stringify(after)), false);

    for (const side of [t.ngo, t.biz]) {
      const me = await request(t.app).get('/v1/impact/me').set('authorization', side.auth);
      assert.equal(me.status, 200);
      assert.equal(me.headers['cache-control'], 'no-store');
      assert.equal(me.body.kgThisMonth, 2);
      assert.equal(me.body.mealsServed, 5);
    }
    assert.equal((await request(t.app).get('/v1/impact/me').set('authorization', t.buyer.auth)).body.kgSaved, 0);
    assert.equal((await request(t.app).get('/v1/impact/me')).status, 401);
  });

  test('a cancelled or open order counts for nothing', async () => {
    const t = await setup();
    const listing = (await t.post()).body;
    const open = (await t.claim(t.ngo.auth, listing.id, 2)).body;
    const gone = (await t.claim(t.buyer.auth, listing.id, 3)).body;
    await request(t.app).post(`/v1/claims/${gone.id}/cancel`).set('authorization', t.buyer.auth);
    assert.ok(open.id);
    const body = (await request(t.app).get('/v1/impact')).body;
    assert.equal(body.kgSaved, 0);
    assert.equal(body.pickups, 0);
  });

  test('months are India\'s: just after midnight on the 1st is already the new month', () => {
    assert.equal(monthStartIso('2026-11'), '2026-10-31T18:30:00.000Z');
    assert.deepEqual(lastSixMonths(new Date('2026-10-31T19:00:00.000Z')), ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    assert.equal(lastSixMonths(new Date('2026-10-31T18:00:00.000Z')).at(-1), '2026-10');
    assert.deepEqual(lastSixMonths(new Date('2026-02-10T00:00:00.000Z')).slice(0, 2), ['2025-09', '2025-10'], 'across a new year');
  });
});

describe('food tags and offers', () => {
  const sale = { kind: 'sale', price: 99, originalPrice: 240 };

  test('a business declares how the food is made; buyers see it on the listing', async () => {
    const t = await setup();
    const res = await t.post({ ...sale, tags: ['healthy', 'no_oil', 'jain'] });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.deepEqual(res.body.tags, ['healthy', 'no_oil', 'jain']);
    const near = await request(t.app).get('/v1/listings').query({ lat: HERE.lat, lng: HERE.lng, radiusKm: 8 }).set('authorization', t.buyer.auth);
    assert.deepEqual(near.body.items[0].tags, ['healthy', 'no_oil', 'jain']);
  });

  test('tags: only known ones, no repeats, not "no oil" and "low oil" together', async () => {
    const t = await setup();
    for (const tags of [['pizza'], ['healthy', 'healthy'], ['no_oil', 'low_oil'], 'healthy', Array.from({ length: 20 }, () => 'healthy')]) {
      const res = await t.post({ ...sale, tags });
      assert.equal(res.status, 400, JSON.stringify(tags));
      assert.equal(res.body.field, 'tags');
    }
  });

  test('1+1 and combos are for sales; a combo says what is in it', async () => {
    const t = await setup();
    const bogo = await t.post({ ...sale, offer: 'bogo' });
    assert.equal(bogo.status, 201, JSON.stringify(bogo.body));
    assert.equal(bogo.body.offer, 'bogo');
    const combo = await t.post({ ...sale, offer: 'combo', offerNote: 'Dal makhani + 2 roti' });
    assert.equal(combo.body.offerNote, 'Dal makhani + 2 roti');
    assert.equal((await t.post({ ...sale, offer: 'combo' })).body.field, 'offerNote');
    assert.equal((await t.post({ offer: 'bogo' })).body.field, 'offer', 'not on a donation');
    assert.equal((await t.post({ ...sale, offer: 'free_lunch' })).status, 400);
    assert.equal((await t.post({ ...sale, offer: 'bogo', price: 200, originalPrice: 240 })).body.field, 'price', 'still at least 40% off');
  });
});

describe('households donate sealed packaged food and groceries', () => {
  const inDays = (d: number) => new Date(Date.now() + d * 86_400_000);
  const ymd = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  async function donate(t: Awaited<ReturnType<typeof setup>>, auth: string, overrides: Record<string, unknown> = {}) {
    const url = (await t.photo()).body.url;
    return request(t.app)
      .post('/v1/listings/home')
      .set('authorization', auth)
      .send({
        itemKind: 'packaged',
        title: 'Biscuits and juice packs',
        foodType: 'veg',
        quantity: 10,
        weightKg: 2.5,
        bestBefore: ymd(inDays(30)),
        pickupUntil: inDays(2).toISOString(),
        sealed: true,
        area: 'Sector 15',
        address: 'House 21, Sector 15',
        location: HERE,
        photos: [url],
        ...overrides,
      });
  }

  test('a person posts a free donation that only NGOs can claim; first name only; address private', async () => {
    const t = await setup();
    const home = await t.account('priya@example.com', 'buyer', { name: 'Priya Sharma' });
    const res = await donate(t, home.auth);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.kind, 'donation');
    assert.equal(res.body.price, 0);
    assert.equal(res.body.itemKind, 'packaged');
    assert.equal(res.body.ownerName, 'Priya', 'never the full name');
    assert.equal(JSON.stringify(res.body).includes('House 21'), false);
    // Another buyer can't take it; a verified NGO can.
    assert.equal((await t.claim(t.buyer.auth, res.body.id, 2)).status, 403);
    const made = await t.claim(t.ngo.auth, res.body.id, 4);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    // The donor confirms the handover with the NGO's code; kg follows the donor's weight (4 of 10 items of 2.5 kg = 1 kg).
    const done = await request(t.app).post(`/v1/claims/${made.body.id}/collect`).set('authorization', home.auth).send({ code: made.body.pickupCode });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal((await t.repos.claims.findFor(t.ngo.id, made.body.id))?.quantityKg, 1);
  });

  test('refused: not sealed, past best-before, pickup after best-before or beyond 7 days, businesses and NGOs', async () => {
    const t = await setup();
    const home = await t.account('priya@example.com', 'buyer');
    const cases: [Record<string, unknown>, string][] = [
      [{ sealed: false }, 'sealed'],
      [{ bestBefore: ymd(inDays(-1)) }, 'bestBefore'],
      [{ bestBefore: ymd(inDays(1)), pickupUntil: inDays(3).toISOString() }, 'pickupUntil'],
      [{ pickupUntil: inDays(8).toISOString() }, 'pickupUntil'],
      [{ itemKind: 'cooked' }, 'itemKind'],
      [{ quantity: 101 }, 'quantity'],
    ];
    for (const [change, field] of cases) {
      const res = await donate(t, home.auth, change);
      assert.equal(res.status, 400, `${field}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.field, field);
    }
    assert.equal((await donate(t, t.biz.auth)).status, 403, 'businesses use the full form');
    assert.equal((await donate(t, t.ngo.auth)).status, 403);
  });

  test('at most 5 live donations at a time per household', async () => {
    const t = await setup();
    const home = await t.account('priya@example.com', 'buyer');
    for (let i = 0; i < 5; i += 1) assert.equal((await donate(t, home.auth)).status, 201);
    const sixth = await donate(t, home.auth);
    assert.equal(sixth.status, 429);
    assert.equal(sixth.body.code, 'too_many_live');
  });
});

describe('food quality: refusing at pickup, ratings', () => {
  async function reserved(t: Awaited<ReturnType<typeof setup>>, quantity = 3, overrides: Record<string, unknown> = {}) {
    const listing = (await t.post({ kind: 'sale', price: 40, originalPrice: 100, ...overrides })).body;
    const made = (await t.claim(t.buyer.auth, listing.id, quantity)).body;
    assert.equal(made.status, 'accepted', JSON.stringify(made));
    return { listing, made };
  }
  const refuse = (t: Awaited<ReturnType<typeof setup>>, auth: string, id: string, body: Record<string, unknown>) =>
    request(t.app).post(`/v1/claims/${id}/refuse`).set('authorization', auth).send(body);
  const review = (t: Awaited<ReturnType<typeof setup>>, auth: string, id: string, body: Record<string, unknown>) =>
    request(t.app).post(`/v1/claims/${id}/review`).set('authorization', auth).send(body);

  test('a taste refusal ends this pickup only: the stock is not offered again, the listing stays, the business sees why', async () => {
    const t = await setup();
    const { listing, made } = await reserved(t);
    const res = await refuse(t, t.buyer.auth, made.id, { reason: 'too_salty', note: '  Far too much salt  ' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, 'refused');
    assert.deepEqual(res.body.refusal, { reason: 'too_salty', note: 'Far too much salt' });
    const after = await t.repos.listings.findById(listing.id);
    assert.equal(after?.remainingQuantity, 7, 'the 3 refused servings are not put back');
    const incoming = await request(t.app).get('/v1/claims/incoming').set('authorization', t.biz.auth);
    assert.equal(incoming.body.items[0].refusal.reason, 'too_salty');
    // Twice, or by someone else, or after the handover: refused.
    assert.equal((await refuse(t, t.buyer.auth, made.id, { reason: 'too_salty' })).status, 409);
  });

  test('a safety refusal takes that listing down; other food from the same business stays', async () => {
    const t = await setup();
    const other = (await t.post({ kind: 'sale', price: 40, originalPrice: 100, title: 'Veg pulao' })).body;
    const otherClaim = (await t.claim(t.ngo.auth, other.id, 1)).body;
    const { listing, made } = await reserved(t, 1);
    assert.equal((await refuse(t, t.buyer.auth, made.id, { reason: 'smells_off' })).status, 200);
    assert.equal(await t.repos.listings.findById(listing.id).then((l) => l?.status === 'active'), false, 'taken down');
    assert.equal((await t.repos.listings.findById(other.id))?.status, 'active');
    assert.equal((await t.repos.claims.findFor(t.ngo.id, otherClaim.id))?.status, 'accepted');
  });

  test('a safety refusal cancels the other open pickups on the same food', async () => {
    const t = await setup();
    const listing = (await t.post({ kind: 'sale', price: 40, originalPrice: 100 })).body;
    const a = (await t.claim(t.buyer.auth, listing.id, 1)).body;
    const ngoClaim = (await t.claim(t.ngo.auth, listing.id, 1)).body;
    assert.equal((await refuse(t, t.buyer.auth, a.id, { reason: 'looks_spoiled' })).status, 200);
    assert.equal((await t.repos.claims.findFor(t.ngo.id, ngoClaim.id))?.status, 'cancelled');
  });

  test('who and what: only the claimant, only a reserved pickup, a known reason, "other" needs words', async () => {
    const t = await setup();
    const { made } = await reserved(t);
    assert.equal((await refuse(t, t.biz.auth, made.id, { reason: 'too_salty' })).status, 409, 'not the business');
    assert.equal((await refuse(t, t.ngo.auth, made.id, { reason: 'too_salty' })).status, 409, 'not someone else');
    assert.equal((await refuse(t, t.buyer.auth, made.id, { reason: 'ugly' })).status, 400);
    assert.equal((await refuse(t, t.buyer.auth, made.id, { reason: 'other' })).status, 400);
    assert.equal((await refuse(t, t.buyer.auth, made.id, { reason: 'too_spicy', note: 'x'.repeat(301) })).status, 400);
    await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: made.pickupCode });
    assert.equal((await refuse(t, t.buyer.auth, made.id, { reason: 'too_spicy' })).status, 409, 'not after the handover');
  });

  test('rating: once, only the claimant, only after collecting; the business average and first names are public', async () => {
    const t = await setup();
    const { listing, made } = await reserved(t);
    assert.equal((await review(t, t.buyer.auth, made.id, { stars: 5 })).status, 409, 'not before collecting');
    await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: made.pickupCode });
    assert.equal((await review(t, t.biz.auth, made.id, { stars: 5 })).status, 409, 'not the business itself');
    assert.equal((await review(t, t.buyer.auth, made.id, { stars: 6 })).status, 400);
    assert.equal((await review(t, t.buyer.auth, made.id, { stars: 2.5 })).status, 400);
    const ok = await review(t, t.buyer.auth, made.id, { stars: 4, comment: 'Good dal' });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.review.stars, 4);
    assert.equal((await review(t, t.buyer.auth, made.id, { stars: 1 })).status, 409, 'never edited');

    const second = await reserved(t, 1);
    await request(t.app).post(`/v1/claims/${second.made.id}/collect`).set('authorization', t.biz.auth).send({ code: second.made.pickupCode });
    await review(t, t.buyer.auth, second.made.id, { stars: 3 });

    const read = await request(t.app).get(`/v1/listings/${listing.id}`).set('authorization', t.ngo.auth);
    assert.deepEqual(read.body.ownerRating, { average: 3.5, count: 2 });
    const reviews = await t.repos.claims.recentReviews(t.biz.id, 5);
    assert.equal(reviews.length, 2);
    assert.deepEqual(Object.keys(reviews.find((r) => r.comment)!).sort(), ['at', 'by', 'comment', 'stars']);
    assert.equal(reviews[0]!.by, 'buyer');
  });

  test('deleting an account removes their review words; the stars stay in the average', async () => {
    const t = await setup();
    const { made } = await reserved(t);
    await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: made.pickupCode });
    await review(t, t.buyer.auth, made.id, { stars: 5, comment: 'Lovely, ask for Ravi' });
    await t.repos.claims.forgetParty(t.buyer.id, 'Deleted account');
    const [r] = await t.repos.claims.recentReviews(t.biz.id, 5);
    assert.equal(r!.comment, undefined);
    assert.deepEqual(await t.repos.claims.ratingFor(t.biz.id), { average: 5, count: 1 });
  });
});

describe('one pickup in detail', () => {
  test('the claimant sees it with the code; the business without the code; anyone else gets 404', async () => {
    const t = await setup();
    const listing = (await t.post({ kind: 'sale', price: 40, originalPrice: 100 })).body;
    const made = (await t.claim(t.buyer.auth, listing.id, 2)).body;
    const mine = await request(t.app).get(`/v1/claims/${made.id}`).set('authorization', t.buyer.auth);
    assert.equal(mine.status, 200);
    assert.equal(mine.body.pickupCode, made.pickupCode);
    assert.equal(mine.headers['cache-control'], 'no-store');
    const theirs = await request(t.app).get(`/v1/claims/${made.id}`).set('authorization', t.biz.auth);
    assert.equal(theirs.status, 200);
    assert.equal(theirs.body.pickupCode, undefined, 'the business types the code; it never receives it');
    assert.equal((await request(t.app).get(`/v1/claims/${made.id}`).set('authorization', t.ngo.auth)).status, 404);
    assert.equal((await request(t.app).get('/v1/claims/not-an-id').set('authorization', t.buyer.auth)).status, 404);
  });
});

describe('units and portion sizes', () => {
  test('plates, pieces, and packs by weight or volume with a size; the price is per portion; impact follows the unit', async () => {
    const t = await setup();
    const packs = await t.post({ kind: 'sale', price: 40, originalPrice: 100, unit: 'g', portionSize: 500, quantity: 6 });
    assert.equal(packs.status, 201, JSON.stringify(packs.body));
    assert.equal(packs.body.unit, 'g');
    assert.equal(packs.body.portionSize, 500);
    const made = (await t.claim(t.buyer.auth, packs.body.id, 2)).body;
    assert.equal(made.unit, 'g');
    assert.equal(made.portionSize, 500);
    assert.equal(made.total, 80, '2 portions × ₹40');
    const done = await request(t.app).post(`/v1/claims/${made.id}/collect`).set('authorization', t.biz.auth).send({ code: made.pickupCode });
    assert.equal(done.body.quantityKg, 1, '2 × 500 g = 1 kg');
    const plates = await t.post({ unit: 'plate', quantity: 5 });
    assert.equal(plates.status, 201);
    assert.equal(plates.body.portionSize, undefined);
    assert.equal((await t.post({ unit: 'l', portionSize: 1.5 })).status, 201, '1.5 L');
  });

  test('a size is required for weight and volume, within limits, and refused for plates and pieces; unknown units refused', async () => {
    const t = await setup();
    for (const bad of [
      { unit: 'g' },
      { unit: 'g', portionSize: 5 },
      { unit: 'g', portionSize: 250.5 },
      { unit: 'kg', portionSize: 51 },
      { unit: 'kg', portionSize: 0.25 },
      { unit: 'plate', portionSize: 2 },
      { unit: 'tonne', portionSize: 1 },
    ]) {
      assert.equal((await t.post(bad)).status, 400, JSON.stringify(bad));
    }
    const old = await t.post();
    assert.equal(old.body.unit, 'servings', 'a client from before units still posts servings');
  });
});

describe('kilograms per unit (impact)', () => {
  test('weight exact, a litre as a kilogram, a plate a meal, a piece a rough 100 g', async () => {
    const { kgForPortions } = await import('../src/config/units.js');
    assert.equal(kgForPortions('g', 250, 4), 1);
    assert.equal(kgForPortions('kg', 1.5, 2), 3);
    assert.equal(kgForPortions('ml', 500, 3), 1.5);
    assert.equal(kgForPortions('l', 1, 2), 2);
    assert.equal(kgForPortions('plate', undefined, 5), 2);
    assert.equal(kgForPortions('servings', undefined, 5), 2);
    assert.equal(kgForPortions('piece', undefined, 10), 1);
  });
});
