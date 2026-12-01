import { test, describe, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { connectMongo, createMongoRepositories, disconnectMongo } from '../src/db/mongo/index.js';
import { BusinessProfileModel, ClaimModel, ListingModel, PushSubscriptionModel, UsageModel } from '../src/db/mongo/models.js';
import { env } from '../src/config/env.js';
import { DUPLICATE_OPEN_CLAIM, type NewListing, type NewPushSubscription, type Repositories } from '../src/db/repositories.js';
import { ApiError } from '../src/utils/errors.js';
import { claimExpiresAt } from '../src/config/marketplace.js';
import type { Listing } from '../src/types/index.js';

/**
 * The listing and claim rules, at the repository seam.
 *
 * By default (`npm test`) these run against the in-memory store, where
 * JavaScript is single-threaded: they prove the CONTRACT and that the memory
 * store keeps it.
 *
 * `npm run test:mongo` runs the SAME tests against the real database in
 * MONGODB_URI, in a separate "resqfood_test" database. That is the proof the
 * Mongo adapter keeps the contract under real parallel load: the 20-way race
 * there is 20 concurrent findOneAndUpdate calls against the server.
 *
 * Ids are valid ObjectIds so both stores take the same code path.
 */

const USE_MONGO = process.env.ANNAPURNA_TEST_STORE === 'mongo';
const TEST_DB = 'resqfood_test';

const OWNER_ID = '65b100000000000000000001';
const SOMEONE_ELSE = '65b100000000000000000002';
const NGO1 = '65b100000000000000000011';
const NGO2 = '65b100000000000000000012';
const NGO3 = '65b100000000000000000013';
const STRANGER = '65b100000000000000000099';

const BALLABGARH = { lat: 28.3396, lng: 77.3216 };
const SECTOR_21C = { lat: 28.3624, lng: 77.3178 }; // ~2.5 km from Ballabgarh
const SURAJKUND = { lat: 28.4698, lng: 77.2856 }; // ~15 km from Ballabgarh

const OWNER = { id: OWNER_ID, name: 'Sharma Restaurant', accountType: 'business' as const };
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const now = () => new Date().toISOString();

function listingInput(overrides: Partial<NewListing> = {}): NewListing {
  return {
    title: 'Veg biryani',
    category: 'grains',
    quantity: 10,
    unit: 'plates',
    kind: 'donation',
    price: 0,
    location: BALLABGARH,
    area: 'Ballabgarh',
    fulfilment: 'pickup',
    availableUntil: inHours(4),
    ...overrides,
  };
}

function claimInput(listing: Listing, claimantId: string, quantity: number) {
  return {
    listingId: listing.id,
    listingTitle: listing.title,
    listingKind: listing.kind,
    claimantId,
    claimantName: 'Meena',
    ownerId: listing.ownerId,
    ownerName: listing.ownerName,
    area: listing.area,
    fulfilment: listing.fulfilment,
    quantity,
    unit: listing.unit,
    total: listing.price * quantity,
    availableUntil: listing.availableUntil,
    expiresAt: claimExpiresAt(listing.kind),
  };
}

let repos: Repositories;

async function clearTestDb() {
  // Only ever the test database — never the one the app uses.
  assert.equal(mongoose.connection.db?.databaseName, TEST_DB);
  await ListingModel.deleteMany({});
  await ClaimModel.deleteMany({});
  await PushSubscriptionModel.deleteMany({});
  await BusinessProfileModel.deleteMany({});
  await UsageModel.deleteMany({});
}

before(async () => {
  if (!USE_MONGO) return;
  if (!env.mongodbUri) throw new Error('test:mongo needs MONGODB_URI in .env');
  await connectMongo(env.mongodbUri, TEST_DB);
  for (const M of [ListingModel, ClaimModel, PushSubscriptionModel, BusinessProfileModel, UsageModel]) {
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

describe('listings: stock', () => {
  test('a new listing starts with all of its quantity remaining, and active', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 12 }));
    assert.equal(l.quantity, 12);
    assert.equal(l.remainingQuantity, 12);
    assert.equal(l.status, 'active');
    assert.equal(l.ownerId, OWNER.id);
  });

  test('20 people racing for 10 plates: exactly 10 win, none oversold', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 10 }));
    const results = await Promise.all(
      Array.from({ length: 20 }, () => repos.listings.reserve(l.id, 1, now()))
    );
    assert.equal(results.filter(Boolean).length, 10);
    const after = await repos.listings.findById(l.id);
    assert.equal(after?.remainingQuantity, 0);
    assert.equal(after?.status, 'reserved');
  });

  test('asking for more than is left fails and takes nothing', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 5 }));
    assert.equal(await repos.listings.reserve(l.id, 6, now()), null);
    assert.equal((await repos.listings.findById(l.id))?.remainingQuantity, 5);
  });

  test('an expired listing cannot be booked', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ availableUntil: inHours(-1) }));
    assert.equal(await repos.listings.reserve(l.id, 1, now()), null);
  });

  test('release gives stock back and reopens a reserved listing', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 3 }));
    await repos.listings.reserve(l.id, 3, now());
    assert.equal((await repos.listings.findById(l.id))?.status, 'reserved');

    await repos.listings.release(l.id, 2);
    const after = await repos.listings.findById(l.id);
    assert.equal(after?.remainingQuantity, 2);
    assert.equal(after?.status, 'active');
  });

  test('releasing against a deleted listing is a quiet no-op', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    await repos.listings.removeForOwner(OWNER.id, l.id);
    await repos.listings.release(l.id, 2); // must not throw
    assert.equal(await repos.listings.findById(l.id), null);
  });

  test('only the owner can delete a listing', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    assert.equal(await repos.listings.removeForOwner(SOMEONE_ELSE, l.id), null);
    assert.ok(await repos.listings.findById(l.id));
    assert.ok(await repos.listings.removeForOwner(OWNER.id, l.id));
  });
});

describe('listings: nearby', () => {
  test('nearest first, with distance computed for this viewer', async () => {
    await repos.listings.create(OWNER, listingInput({ title: 'far', location: SECTOR_21C }));
    await repos.listings.create(OWNER, listingInput({ title: 'near', location: BALLABGARH }));
    const found = await repos.listings.nearby(BALLABGARH, 11, now());
    assert.deepEqual(found.map((l) => l.title), ['near', 'far']);
    const [near, far] = found.map((l) => l.distanceKm);
    assert.ok(near !== undefined && near < 0.01);
    assert.ok(far !== undefined && far > 2 && far < 3, `got ${far}`);
  });

  test('the radius EXCLUDES — 11 km and 25 km give different counts', async () => {
    await repos.listings.create(OWNER, listingInput({ location: BALLABGARH }));
    await repos.listings.create(OWNER, listingInput({ location: SURAJKUND }));
    assert.equal((await repos.listings.nearby(BALLABGARH, 11, now())).length, 1);
    assert.equal((await repos.listings.nearby(BALLABGARH, 25, now())).length, 2);
  });

  test('expired and fully booked listings are not shown', async () => {
    await repos.listings.create(OWNER, listingInput({ availableUntil: inHours(-1) }));
    const booked = await repos.listings.create(OWNER, listingInput({ quantity: 1 }));
    await repos.listings.reserve(booked.id, 1, now());
    assert.equal((await repos.listings.nearby(BALLABGARH, 11, now())).length, 0);
  });

  test('distance is never written back onto the listing', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    await repos.listings.nearby(BALLABGARH, 11, now());
    assert.equal('distanceKm' in ((await repos.listings.findById(l.id)) ?? {}), false);
  });
});

describe('claims', () => {
  test('a second open claim on the same listing by the same person is a 409', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    await repos.claims.create(claimInput(l, NGO1, 2));
    await assert.rejects(
      repos.claims.create(claimInput(l, NGO1, 2)),
      (err: unknown) => err instanceof ApiError && err.status === 409 && err.message === DUPLICATE_OPEN_CLAIM
    );
  });

  test('once the first claim is closed, the same person can claim again', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    const first = await repos.claims.create(claimInput(l, NGO1, 2));
    await repos.claims.transition(first.id, { from: ['pending'], claimantId: NGO1 }, { status: 'cancelled' });
    const second = await repos.claims.create(claimInput(l, NGO1, 2));
    assert.equal(second.status, 'pending');
  });

  test('a double-tapped cancel closes the claim exactly once', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    const c = await repos.claims.create(claimInput(l, NGO1, 2));
    const [a, b] = await Promise.all([
      repos.claims.transition(c.id, { from: ['pending', 'accepted'], claimantId: NGO1 }, { status: 'cancelled' }),
      repos.claims.transition(c.id, { from: ['pending', 'accepted'], claimantId: NGO1 }, { status: 'cancelled' }),
    ]);
    assert.equal([a, b].filter(Boolean).length, 1);
  });

  test('the guard enforces who: a claimant cannot accept, a stranger cannot cancel', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    const c = await repos.claims.create(claimInput(l, NGO1, 2));
    assert.equal(await repos.claims.transition(c.id, { from: ['pending'], ownerId: NGO1 }, { status: 'accepted' }), null);
    assert.equal(await repos.claims.transition(c.id, { from: ['pending'], claimantId: STRANGER }, { status: 'cancelled' }), null);
    const accepted = await repos.claims.transition(
      c.id,
      { from: ['pending'], ownerId: OWNER.id },
      { status: 'accepted', pickupCode: '4821', claimantPhone: '9876543212' }
    );
    assert.equal(accepted?.status, 'accepted');
    assert.equal(accepted?.pickupCode, '4821');
  });

  test('collect only matches the right pickup code', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    const c = await repos.claims.create(claimInput(l, NGO1, 2));
    await repos.claims.transition(c.id, { from: ['pending'], ownerId: OWNER.id }, { status: 'accepted', pickupCode: '4821' });
    const guard = (code: string) => ({ from: ['accepted' as const], ownerId: OWNER.id, pickupCode: code });
    assert.equal(await repos.claims.transition(c.id, guard('0000'), { status: 'collected' }), null);
    const done = await repos.claims.transition(c.id, guard('4821'), { status: 'collected', collectedAt: now() });
    assert.equal(done?.status, 'collected');
  });

  test('reads are scoped: a stranger cannot see a claim by guessing its id', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    const c = await repos.claims.create(claimInput(l, NGO1, 2));
    assert.equal(await repos.claims.findFor(STRANGER, c.id), null);
    assert.ok(await repos.claims.findFor(NGO1, c.id));
    assert.ok(await repos.claims.findFor(OWNER.id, c.id));
    assert.equal((await repos.claims.listFor(STRANGER)).length, 0);
    assert.equal((await repos.claims.listFor(OWNER.id)).length, 1);
  });

  test('expiredOpen finds open claims (pending or accepted) past their pickup deadline, nothing collected or fresh', async () => {
    const l = await repos.listings.create(OWNER, listingInput());
    const stale = await repos.claims.create({ ...claimInput(l, NGO1, 1), expiresAt: inHours(-1) });
    const fresh = await repos.claims.create(claimInput(l, NGO2, 1));
    const acceptedStale = await repos.claims.create({ ...claimInput(l, NGO3, 1), expiresAt: inHours(-1) });
    await repos.claims.transition(acceptedStale.id, { from: ['pending'], ownerId: OWNER.id }, { status: 'accepted' });
    const collected = await repos.claims.create({ ...claimInput(l, STRANGER, 1), expiresAt: inHours(-1) });
    await repos.claims.transition(collected.id, { from: ['pending'] }, { status: 'collected' });

    const ids = (await repos.claims.expiredOpen(now())).map((c) => c.id).sort();
    assert.deepEqual(ids, [stale.id, acceptedStale.id].sort());
    assert.ok(!ids.includes(fresh.id));
  });

  test('the full section 8 sequence: book, cancel twice, stock comes back once', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 10 }));
    assert.ok(await repos.listings.reserve(l.id, 4, now()));
    const c = await repos.claims.create(claimInput(l, NGO1, 4));

    for (let tap = 0; tap < 2; tap++) {
      const won = await repos.claims.transition(
        c.id,
        { from: ['pending', 'accepted'], claimantId: NGO1 },
        { status: 'cancelled' }
      );
      if (won) await repos.listings.release(l.id, won.quantity);
    }
    assert.equal((await repos.listings.findById(l.id))?.remainingQuantity, 10);
  });
});

describe('admin overview (listing and claim counts)', () => {
  test('live food, pickups since a time, and servings rescued ever', async () => {
    const live = await repos.listings.create(OWNER, listingInput({ quantity: 10 }));
    await repos.listings.create(OWNER, listingInput({ availableUntil: inHours(-1) })); // not live: past safe time
    const early = await repos.claims.create(claimInput(live, NGO1, 2));
    await repos.claims.transition(early.id, { from: ['pending'] }, { status: 'collected', collectedAt: inHours(-30) });
    const today = await repos.claims.create(claimInput(live, NGO2, 3));
    await repos.claims.transition(today.id, { from: ['pending'] }, { status: 'collected', collectedAt: inHours(-1) });
    await repos.claims.create(claimInput(live, NGO3, 4)); // still open: not rescued yet

    const o = await repos.stats.overview(now(), inHours(-12));
    assert.equal(o.listingsLive, 1);
    assert.equal(o.pickupsToday, 1);
    assert.equal(o.servingsRescued, 5);
  });
});

describe('impact (aggregated, for the home page)', () => {
  // October and November 2026 as India counts them: each starts at 18:30 UTC the day before.
  const MONTHS = [
    { month: '2026-10', fromIso: '2026-09-30T18:30:00.000Z' },
    { month: '2026-11', fromIso: '2026-10-31T18:30:00.000Z' },
  ];
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

  test('kg per Indian month (boundary inclusive), stored kg or servings x 0.4 for older pickups, open claims ignored', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 20 }));
    const collect = async (claimant: string, qty: number, at: string, quantityKg?: number) => {
      const c = await repos.claims.create(claimInput(l, claimant, qty));
      await repos.claims.transition(c.id, { from: ['pending'] }, { status: 'collected', collectedAt: at, ...(quantityKg === undefined ? {} : { quantityKg }) });
    };
    await collect(NGO1, 4, '2026-10-31T18:00:00.000Z', 2); // 23:30 on 31 Oct in India: October
    await collect(NGO2, 5, '2026-10-31T18:30:00.000Z'); // midnight 1 Nov in India: November; no stored kg -> 2
    await collect(NGO3, 1, '2026-09-15T10:00:00.000Z'); // before the months asked: in the totals only
    await repos.claims.create(claimInput(l, STRANGER, 3)); // still open: not counted

    const t = await repos.stats.impact(MONTHS);
    close(t.kg, 4.4);
    assert.equal(t.servings, 10);
    assert.equal(t.pickups, 3);
    assert.deepEqual(t.byMonth.map((m) => m.month), ['2026-10', '2026-11']);
    close(t.byMonth[0]!.kg, 2);
    close(t.byMonth[1]!.kg, 2);
  });

  test('personal impact counts only this person, either side of the handover', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 20 }));
    for (const [who, qty, at] of [[NGO1, 5, '2026-11-02T10:00:00.000Z'], [NGO1, 1, '2026-10-10T10:00:00.000Z'], [NGO2, 10, '2026-11-03T10:00:00.000Z']] as const) {
      const c = await repos.claims.create(claimInput(l, who, qty));
      await repos.claims.transition(c.id, { from: ['pending'] }, { status: 'collected', collectedAt: at });
    }
    const ngo = await repos.stats.personalImpact(NGO1, MONTHS[1]!.fromIso);
    close(ngo.kgSince, 2);
    close(ngo.kgEver, 2.4);
    assert.equal(ngo.pickupsEver, 2);
    const owner = await repos.stats.personalImpact(OWNER_ID, MONTHS[1]!.fromIso);
    close(owner.kgEver, 6.4);
    assert.equal(owner.servingsEver, 16);
    assert.equal((await repos.stats.personalImpact(STRANGER, MONTHS[1]!.fromIso)).pickupsEver, 0);
  });
});

describe('business profiles', () => {
  const profile = (name: string, location = BALLABGARH) => ({
    name,
    type: 'restaurant' as const,
    cuisines: ['north_indian' as const],
    address: 'Shop 4, main market',
    area: 'Ballabgarh',
    city: 'Faridabad',
    state: 'Haryana',
    pin: '121004',
    location,
    hours: { mon: { closed: true as const }, tue: { closed: true as const }, wed: { closed: true as const }, thu: { closed: true as const }, fri: { closed: true as const }, sat: { closed: true as const }, sun: { closed: false as const, open: '10:00', close: '22:00' } },
    phone: '9876543210',
    gstin: '27AAPFU0939F1ZV',
    features: [],
    payments: ['upi' as const],
  });

  test('one per business; saving again replaces it, a cleared field is cleared', async () => {
    await repos.businesses.save(OWNER_ID, profile('Sharma Dhaba'), now());
    const again = await repos.businesses.save(OWNER_ID, { ...profile('Sharma Dhaba 2') }, now());
    assert.equal(again.name, 'Sharma Dhaba 2');
    const { gstin: _gone, ...withoutGstin } = profile('Sharma Dhaba 3');
    const cleared = await repos.businesses.save(OWNER_ID, withoutGstin, now());
    assert.equal(cleared.gstin, undefined);
    assert.equal((await repos.businesses.findOwn(OWNER_ID))?.gstin, undefined);
    assert.equal((await repos.businesses.findOwn(SOMEONE_ELSE)), null);
  });

  test('search: nearest first within the radius, typed text matched literally, public fields only', async () => {
    await repos.businesses.save(OWNER_ID, profile('Sharma Dhaba (Ballabgarh)'), now());
    await repos.businesses.save(SOMEONE_ELSE, profile('Sector 21 Cafe', SECTOR_21C), now());
    await repos.businesses.save(STRANGER, profile('Surajkund Grill', SURAJKUND), now());
    const near = await repos.businesses.search(BALLABGARH, 8, '', 10);
    assert.deepEqual(near.map((b) => b.name), ['Sharma Dhaba (Ballabgarh)', 'Sector 21 Cafe']);
    assert.ok((near[1]?.distanceKm ?? 0) > 2 && (near[1]?.distanceKm ?? 0) < 3.5);
    assert.equal((await repos.businesses.search(BALLABGARH, 14, '', 10)).length, 2, 'Surajkund is ~15 km away');
    assert.deepEqual((await repos.businesses.search(BALLABGARH, 8, 'CAFE', 10)).map((b) => b.name), ['Sector 21 Cafe']);
    assert.equal((await repos.businesses.search(BALLABGARH, 8, '(Ballabgarh)', 10)).length, 1, 'brackets are text, not a pattern');
    assert.equal((await repos.businesses.search(BALLABGARH, 8, '.*', 10)).length, 0);
    const text = JSON.stringify(near);
    assert.equal(text.includes('Shop 4') || text.includes('9876543210') || text.includes('27AAPFU0939F1ZV'), false);
  });
});

describe('push devices (food alerts)', () => {
  const device = (userId: string, n: number, location = BALLABGARH): NewPushSubscription => ({
    userId,
    endpoint: `https://fcm.googleapis.com/fcm/send/device-${n}`,
    keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) },
    location,
    radiusKm: 8,
    donations: true,
    sales: true,
    vegOnly: false,
    orders: true,
    language: 'en',
  });

  test('one record per endpoint: saving again updates it (a shared phone changes owner), never a duplicate', async () => {
    const first = await repos.push.upsert(device(NGO1, 1), now());
    const again = await repos.push.upsert({ ...device(NGO2, 1), radiusKm: 3 }, new Date(Date.now() + 60_000).toISOString());
    assert.equal(again.id, first.id);
    assert.equal(again.userId, NGO2);
    assert.equal(again.radiusKm, 3);
    assert.equal(again.createdAt, first.createdAt);
    assert.equal((await repos.push.listForUser(NGO1)).length, 0);
    assert.equal((await repos.push.listForUser(NGO2)).length, 1);
  });

  test('near: only within the distance, nearest first, with the distance in km', async () => {
    await repos.push.upsert(device(NGO1, 1, SECTOR_21C), now());
    await repos.push.upsert(device(NGO2, 2, BALLABGARH), now());
    await repos.push.upsert(device(NGO3, 3, SURAJKUND), now());
    const found = await repos.push.near(BALLABGARH, 14);
    assert.deepEqual(
      found.map((d) => d.userId),
      [NGO2, NGO1]
    );
    assert.ok(found[1]!.distanceKm > 2 && found[1]!.distanceKm < 3, String(found[1]!.distanceKm));
  });

  test('one alert slot per device per gap, even when 20 alerts race for it', async () => {
    const d = await repos.push.upsert(device(NGO1, 1), now());
    const at = Date.now();
    const iso = (ms: number) => new Date(ms).toISOString();
    const gap = 10 * 60_000;
    const wins = await Promise.all(Array.from({ length: 20 }, () => repos.push.claimSendSlot(d.id, iso(at), iso(at - gap))));
    assert.equal(wins.filter(Boolean).length, 1);
    assert.equal(await repos.push.claimSendSlot(d.id, iso(at + 5 * 60_000), iso(at + 5 * 60_000 - gap)), false, 'too soon');
    assert.equal(await repos.push.claimSendSlot(d.id, iso(at + 11 * 60_000), iso(at + 11 * 60_000 - gap)), true, 'after the gap');
  });

  test('removing: only your own device, a device that is gone, or everything of one person', async () => {
    await repos.push.upsert(device(NGO1, 1), now());
    await repos.push.upsert(device(NGO1, 2), now());
    await repos.push.upsert(device(NGO2, 3), now());
    assert.equal(await repos.push.remove(NGO2, device(NGO1, 1).endpoint), false, "not someone else's");
    assert.equal(await repos.push.remove(NGO1, device(NGO1, 1).endpoint), true);
    await repos.push.removeEndpoint(device(NGO2, 3).endpoint);
    assert.equal((await repos.push.listForUser(NGO2)).length, 0);
    await repos.push.upsert(device(NGO2, 4), now());
    await repos.push.removeForUser(NGO1);
    assert.equal((await repos.push.listForUser(NGO1)).length, 0);
    assert.equal((await repos.push.listForUser(NGO2)).length, 1);
  });
});

describe('daily usage (recipe ideas)', () => {
  test('20 parallel takes against a limit of 3: exactly 3 counted', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => repos.usage.take('recipes:u1', '2026-12-01', 3)));
    assert.equal(results.filter(Boolean).length, 3);
    assert.equal(await repos.usage.used('recipes:u1', '2026-12-01'), 3);
    assert.equal(await repos.usage.used('recipes:u1', '2026-12-02'), 0, 'a new day starts at 0');
  });

  test('giving back never goes below 0, and frees a slot', async () => {
    await repos.usage.giveBack('recipes:u2', '2026-12-01');
    assert.equal(await repos.usage.used('recipes:u2', '2026-12-01'), 0);
    assert.equal(await repos.usage.take('recipes:u2', '2026-12-01', 1), true);
    assert.equal(await repos.usage.take('recipes:u2', '2026-12-01', 1), false);
    await repos.usage.giveBack('recipes:u2', '2026-12-01');
    assert.equal(await repos.usage.take('recipes:u2', '2026-12-01', 1), true);
  });
});

describe('ratings', () => {
  test('a rating is written once, only by the claimant, only after collecting; averages and first names', async () => {
    const l = await repos.listings.create(OWNER, listingInput({ quantity: 10 }));
    const c = await repos.claims.create({ ...claimInput(l, NGO1, 2), claimantName: 'Meena Gupta' });
    const at = new Date().toISOString();
    assert.equal(await repos.claims.review(c.id, NGO1, { stars: 5, at }), null, 'not before collecting');
    await repos.claims.transition(c.id, { from: ['pending'] }, { status: 'accepted', pickupCode: '1234' });
    await repos.claims.transition(c.id, { from: ['accepted'] }, { status: 'collected', collectedAt: at });
    assert.equal(await repos.claims.review(c.id, OWNER_ID, { stars: 5, at }), null, 'not someone else');
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => repos.claims.review(c.id, NGO1, { stars: i + 1, comment: 'ok', at })));
    assert.equal(results.filter(Boolean).length, 1, 'parallel taps: one rating');
    const rating = await repos.claims.ratingFor(OWNER_ID);
    assert.equal(rating.count, 1);
    const [r] = await repos.claims.recentReviews(OWNER_ID, 5);
    assert.equal(r!.by, 'Meena');
    assert.equal(r!.comment, 'ok');
  });
});
