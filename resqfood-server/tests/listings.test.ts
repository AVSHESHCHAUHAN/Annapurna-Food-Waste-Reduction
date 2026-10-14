import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { claimExpiresAt } from '../src/config/marketplace.js';
import type { Repositories } from '../src/db/repositories.js';

/**
 * /v1/listings and the read side of /v1/claims, over HTTP.
 * Every permission here is checked on the server — the tests send the
 * requests a hostile client would, not just the ones the app sends.
 */

const BALLABGARH = { lat: 28.3396, lng: 77.3216 };
const SURAJKUND = { lat: 28.4698, lng: 77.2856 }; // ~15 km away

let app: Express;
let repos: Repositories;
let seq = 0;

beforeEach(() => {
  repos = createMemoryRepositories();
  app = createApp(repos, { authRateLimit: 10_000 });
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

async function signUp(accountType: 'consumer' | 'business' | 'ngo', extra: Record<string, unknown> = {}) {
  seq++;
  const res = await request(app)
    .post('/v1/auth/register')
    .send({
      name: `User ${seq}`,
      email: `u${seq}@example.com`,
      password: 'correct-horse-battery',
      phone: `98765000${String(seq).padStart(2, '0')}`,
      accountType,
      ...(accountType === 'business' ? { businessName: `Dhaba ${seq}` } : {}),
      ...extra,
    });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body as { token: string; user: { id: string } };
}

async function verifiedBusiness() {
  const b = await signUp('business');
  await repos.users.setVerification(b.user.id, 'verified');
  return b;
}

function listingBody(overrides: Record<string, unknown> = {}) {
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

describe('listings: who may list', () => {
  test('a household cannot list food', async () => {
    const c = await signUp('consumer');
    const res = await request(app).post('/v1/listings').set(auth(c.token)).send(listingBody());
    assert.equal(res.status, 403);
  });

  test('an unverified business is refused and told what is missing', async () => {
    const b = await signUp('business');
    const res = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody());
    assert.equal(res.status, 403);
    assert.match(res.body.message, /FSSAI/);
  });

  test('a rejected business is told why', async () => {
    const b = await signUp('business');
    await repos.users.setVerification(b.user.id, 'rejected', 'Licence number does not match the name');
    const res = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody());
    assert.equal(res.status, 403);
    assert.match(res.body.message, /does not match the name/);
  });

  test('a verified business can list; stock starts full and the owner name is the business name', async () => {
    const b = await verifiedBusiness();
    const res = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ quantity: 12 }));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.quantity, 12);
    assert.equal(res.body.remainingQuantity, 12);
    assert.equal(res.body.status, 'active');
    assert.equal(res.body.ownerId, b.user.id);
    assert.match(res.body.ownerName, /^Dhaba /);
    assert.equal(typeof res.body.id, 'string');
    assert.equal('_id' in res.body, false);
  });

  test('listing needs a token', async () => {
    assert.equal((await request(app).post('/v1/listings').send(listingBody())).status, 401);
    assert.equal((await request(app).get('/v1/listings?lat=28&lng=77')).status, 401);
  });
});

describe('listings: validation', () => {
  test('rejects a base64 photo, naming the upload route', async () => {
    const b = await verifiedBusiness();
    const res = await request(app)
      .post('/v1/listings')
      .set(auth(b.token))
      .send(listingBody({ imageUrl: 'data:image/jpeg;base64,AAAA' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'imageUrl');
  });

  test('rejects a collection time in the past, and one more than 72 hours away', async () => {
    const b = await verifiedBusiness();
    const past = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ availableUntil: inHours(-1) }));
    assert.equal(past.status, 400);
    assert.equal(past.body.field, 'availableUntil');
    const far = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ availableUntil: inHours(100) }));
    assert.equal(far.status, 400);
  });

  test('a donation must be free and a sale must have a price', async () => {
    const b = await verifiedBusiness();
    const paidDonation = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ price: 20 }));
    assert.equal(paidDonation.status, 400);
    assert.equal(paidDonation.body.field, 'price');
    const freeSale = await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ kind: 'sale', price: 0 }));
    assert.equal(freeSale.status, 400);
  });

  test('a client cannot set its own stock, status or owner', async () => {
    const b = await verifiedBusiness();
    const res = await request(app)
      .post('/v1/listings')
      .set(auth(b.token))
      .send(listingBody({ remainingQuantity: 999, status: 'collected', ownerId: 'someone-else' }));
    assert.equal(res.status, 400);
  });

  test('nearby needs a valid location', async () => {
    const c = await signUp('consumer');
    assert.equal((await request(app).get('/v1/listings').set(auth(c.token))).status, 400);
    assert.equal((await request(app).get('/v1/listings?lat=200&lng=77').set(auth(c.token))).status, 400);
  });
});

describe('listings: reading', () => {
  test('nearby is nearest first, with distance, and the radius excludes', async () => {
    const b = await verifiedBusiness();
    await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ title: 'Far', location: SURAJKUND, area: 'Surajkund' }));
    await request(app).post('/v1/listings').set(auth(b.token)).send(listingBody({ title: 'Near' }));
    const c = await signUp('consumer');
    const near = await request(app).get(`/v1/listings?lat=${BALLABGARH.lat}&lng=${BALLABGARH.lng}&radiusKm=11`).set(auth(c.token));
    assert.equal(near.status, 200);
    assert.deepEqual(near.body.map((l: { title: string }) => l.title), ['Near']);
    assert.ok(near.body[0].distanceKm < 0.1);
    const wide = await request(app).get(`/v1/listings?lat=${BALLABGARH.lat}&lng=${BALLABGARH.lng}&radiusKm=25`).set(auth(c.token));
    assert.deepEqual(wide.body.map((l: { title: string }) => l.title), ['Near', 'Far']);
  });

  test('/mine shows only my own listings', async () => {
    const a = await verifiedBusiness();
    const other = await verifiedBusiness();
    await request(app).post('/v1/listings').set(auth(a.token)).send(listingBody({ title: 'Mine' }));
    await request(app).post('/v1/listings').set(auth(other.token)).send(listingBody({ title: 'Theirs' }));
    const res = await request(app).get('/v1/listings/mine').set(auth(a.token));
    assert.deepEqual(res.body.map((l: { title: string }) => l.title), ['Mine']);
  });

  test('a made-up listing id is a 404', async () => {
    const c = await signUp('consumer');
    assert.equal((await request(app).get('/v1/listings/does-not-exist').set(auth(c.token))).status, 404);
  });
});

describe('listings: deleting', () => {
  test('only the owner can take a listing down; anyone else gets 404', async () => {
    const owner = await verifiedBusiness();
    const other = await verifiedBusiness();
    const created = await request(app).post('/v1/listings').set(auth(owner.token)).send(listingBody());
    const id = created.body.id;
    assert.equal((await request(app).delete(`/v1/listings/${id}`).set(auth(other.token))).status, 404);
    assert.equal((await request(app).get(`/v1/listings/${id}`).set(auth(other.token))).status, 200);
    assert.equal((await request(app).delete(`/v1/listings/${id}`).set(auth(owner.token))).status, 200);
    assert.equal((await request(app).get(`/v1/listings/${id}`).set(auth(owner.token))).status, 404);
  });
});

describe('claims: what each side can see', () => {
  async function setup() {
    const owner = await verifiedBusiness();
    const claimant = await signUp('ngo');
    const stranger = await signUp('consumer');
    const listing = (await request(app).post('/v1/listings').set(auth(owner.token)).send(listingBody())).body;
    const claim = await repos.claims.create({
      listingId: listing.id,
      listingTitle: listing.title,
      listingKind: listing.kind,
      claimantId: claimant.user.id,
      claimantName: 'Meena',
      ownerId: owner.user.id,
      ownerName: listing.ownerName,
      area: listing.area,
      fulfilment: listing.fulfilment,
      quantity: 2,
      unit: listing.unit,
      total: 0,
      availableUntil: listing.availableUntil,
      expiresAt: claimExpiresAt('donation'),
    });
    return { owner, claimant, stranger, claim };
  }
  const SECRET = ['claimantPhone', 'ownerPhone', 'pickupLocation', 'pickupAddress', 'pickupCode'];

  test('before acceptance nobody sees phones, location or code', async () => {
    const { owner, claimant, claim } = await setup();
    // Even if those fields were somehow filled in early, they must not leave the server.
    await repos.claims.transition(claim.id, { from: ['pending'] }, {
      status: 'pending', claimantPhone: '9', ownerPhone: '8', pickupCode: '1234', pickupLocation: BALLABGARH,
    });
    for (const who of [owner, claimant]) {
      const res = await request(app).get('/v1/claims').set(auth(who.token));
      assert.equal(res.body.length, 1);
      for (const key of SECRET) assert.equal(key in res.body[0], false, `${key} leaked before acceptance`);
    }
  });

  test('after acceptance: both see contact and location; only the claimant sees the code', async () => {
    const { owner, claimant, claim } = await setup();
    await repos.claims.transition(claim.id, { from: ['pending'], ownerId: owner.user.id }, {
      status: 'accepted', claimantPhone: '9876500001', ownerPhone: '9876500002', pickupCode: '4821', pickupLocation: BALLABGARH,
    });
    const ownerView = (await request(app).get('/v1/claims').set(auth(owner.token))).body[0];
    const claimantView = (await request(app).get('/v1/claims').set(auth(claimant.token))).body[0];
    assert.equal(ownerView.claimantPhone, '9876500001');
    assert.deepEqual(ownerView.pickupLocation, BALLABGARH);
    assert.equal('pickupCode' in ownerView, false, 'the business must never see the pickup code');
    assert.equal(claimantView.ownerPhone, '9876500002');
    assert.equal(claimantView.pickupCode, '4821');
  });

  test('a stranger sees no claims at all', async () => {
    const { stranger } = await setup();
    const res = await request(app).get('/v1/claims').set(auth(stranger.token));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
  });
});
