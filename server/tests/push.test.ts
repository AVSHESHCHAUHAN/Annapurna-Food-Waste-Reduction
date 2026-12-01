import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import request from 'supertest';
import webpush from 'web-push';
import { createApp } from '../src/app.js';
import { createMemoryRepositories } from '../src/db/memory/index.js';
import { MemoryDocumentStore } from '../src/services/documents/index.js';
import { MemoryMailer } from '../src/services/email/index.js';
import { isPushEndpoint, vapidPairMatches, notifyNearby, notifyOrder, PUSH_TEXT, pushRequest, type PushMessage, type PushSender, type PushTarget } from '../src/services/push/index.js';
import { cancelClaim, claimListing, sweepExpiredClaims, withdrawListing, type OrderEvent } from '../src/services/market.js';
import { startSession } from '../src/services/sessions.js';
import type { AccountType, Listing, StoredUser } from '../src/types/index.js';
import { defaultVerificationStatus } from '../src/utils/accounts.js';

/**
 * Nearby-food alerts (Web Push). A fake sender stands in for the push
 * services: nothing leaves the machine. What is proved here: who is told
 * (radius, kind, veg, role, never the poster), how often (one per device
 * per 10 minutes), that only real push services are ever called (no SSRF),
 * that a device's point is stored rounded, and that gone devices are dropped.
 */
const HERE = { lat: 28.4089, lng: 77.3178 };
const KEYS = { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) };
const PUBLIC_KEY = 'P'.repeat(87);
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
/** About `km` north of HERE. */
const north = (km: number) => ({ lat: HERE.lat + km / 111.2, lng: HERE.lng });

class FakeSender implements PushSender {
  sent: { target: PushTarget; message: PushMessage; ttl: number }[] = [];
  gone = new Set<string>();
  broken = new Set<string>();
  async send(target: PushTarget, message: PushMessage, ttl: number) {
    if (this.gone.has(target.endpoint)) throw Object.assign(new Error('gone'), { statusCode: 410 });
    if (this.broken.has(target.endpoint)) throw Object.assign(new Error('push service error'), { statusCode: 500 });
    this.sent.push({ target, message, ttl });
  }
}

let counter = 0;
const endpoint = () => `https://fcm.googleapis.com/fcm/send/device-${(counter += 1)}`;

async function setup(sender: FakeSender | null = new FakeSender()) {
  const repos = createMemoryRepositories();
  let clock = Date.now();
  const now = () => new Date(clock);
  const mailer = new MemoryMailer();
  const app = createApp(repos, {
    mailer,
    documents: new MemoryDocumentStore(),
    photos: new MemoryDocumentStore(),
    authRateLimit: 10_000,
    emailRateLimit: 10_000,
    pushSender: sender,
    pushPublicKey: sender ? PUBLIC_KEY : null,
    clock: now,
  });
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
  const subscribe = (auth: string, overrides: Record<string, unknown> = {}) =>
    request(app)
      .post('/v1/push/subscriptions')
      .set('authorization', auth)
      .send({ endpoint: endpoint(), keys: KEYS, location: HERE, radiusKm: 8, donations: false, sales: true, vegOnly: false, language: 'en', ...overrides });
  const listing = (overrides: Partial<Listing> = {}): Listing =>
    ({
      id: `l${(counter += 1)}`,
      ownerId: 'someone-else',
      ownerName: 'Sharma Dhaba',
      ownerType: 'business',
      kind: 'sale',
      title: 'Veg thali',
      quantity: 10,
      remainingQuantity: 10,
      unit: 'servings',
      price: 70,
      category: 'other',
      location: HERE,
      area: 'Sector 15',
      fulfilment: 'pickup',
      availableUntil: inHours(4),
      pickupUntil: inHours(3),
      status: 'active',
      foodType: 'veg',
      createdAt: new Date(clock).toISOString(),
      ...overrides,
    }) as Listing;
  const tick = (minutes: number) => {
    clock += minutes * 60_000;
  };
  return { app, repos, sender, mailer, account, subscribe, listing, tick, deps: { repos, sender, now } };
}

describe('subscribing', () => {
  test('only real push services are accepted (the server would POST to it: no SSRF)', () => {
    assert.equal(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true);
    assert.equal(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc'), true);
    assert.equal(isPushEndpoint('https://web.push.apple.com/abc'), true);
    assert.equal(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=abc'), true);
    for (const bad of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com:8443/x',
      'https://localhost/x',
      'https://169.254.169.254/metadata',
      'https://evil.com/fcm.googleapis.com',
      'https://fcm.googleapis.com.evil.com/x',
      'https://user:pw@fcm.googleapis.com/x',
      'not a url',
    ]) {
      assert.equal(isPushEndpoint(bad), false, bad);
    }
  });

  test('a buyer subscribes; the point is stored rounded to about 1 km; keys never come back', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    const res = await t.subscribe(buyer.auth, { location: { lat: 28.40893, lng: 77.31784 } });
    assert.equal(res.status, 201);
    assert.equal(res.body.keys, undefined);
    const [stored] = await t.repos.push.listForUser(buyer.id);
    assert.deepEqual(stored?.location, { lat: 28.41, lng: 77.32 });
    const listed = await request(t.app).get('/v1/push/subscriptions').set('authorization', buyer.auth);
    assert.equal(listed.body.items.length, 1);
    assert.equal(listed.body.items[0].keys, undefined);
  });

  test('keys are accepted padded or not (browsers send base64url); anything else is refused', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    assert.equal((await t.subscribe(buyer.auth, { keys: { p256dh: `${'B'.repeat(87)}=`, auth: `${'A'.repeat(22)}==` } })).status, 201);
    assert.equal((await t.subscribe(buyer.auth, { keys: { p256dh: `${'B'.repeat(86)}+/`, auth: 'A'.repeat(22) } })).status, 400);
    assert.equal((await t.subscribe(buyer.auth, { keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) + '===' } })).status, 400);
  });

  test('refused: a made-up endpoint, a business, a buyer asking for donations, nothing chosen, a bad radius', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    const biz = await t.account('biz@example.com', 'business', { verificationStatus: 'verified' });
    assert.equal((await t.subscribe(buyer.auth, { endpoint: 'https://169.254.169.254/latest' })).status, 400);
    assert.equal((await t.subscribe(biz.auth)).status, 403);
    const donations = await t.subscribe(buyer.auth, { donations: true });
    assert.equal(donations.status, 400);
    assert.equal(donations.body.code, 'donations_ngo_only');
    assert.equal((await t.subscribe(buyer.auth, { sales: false, orders: false })).body.code, 'nothing_chosen');
    assert.equal((await t.subscribe(buyer.auth, { radiusKm: 20 })).status, 400);
    assert.equal((await request(t.app).post('/v1/push/subscriptions').send({})).status, 401);
  });

  test('one person cannot remove another person\'s device', async () => {
    const t = await setup();
    const a = await t.account('a@example.com', 'buyer');
    const b = await t.account('b@example.com', 'buyer');
    const mine = (await t.subscribe(a.auth)).body.endpoint;
    await request(t.app).delete('/v1/push/subscriptions').set('authorization', b.auth).send({ endpoint: mine });
    assert.equal((await t.repos.push.listForUser(a.id)).length, 1);
    await request(t.app).delete('/v1/push/subscriptions').set('authorization', a.auth).send({ endpoint: mine });
    assert.equal((await t.repos.push.listForUser(a.id)).length, 0);
  });

  test('at most 5 devices a person: a sixth replaces the oldest', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    const first = (await t.subscribe(buyer.auth)).body.endpoint;
    for (let i = 0; i < 4; i += 1) {
      t.tick(1);
      await t.subscribe(buyer.auth);
    }
    t.tick(1);
    await t.subscribe(buyer.auth);
    const devices = await t.repos.push.listForUser(buyer.id);
    assert.equal(devices.length, 5);
    assert.ok(!devices.some((d) => d.endpoint === first));
  });

  test('a VAPID public key is checked against its private key (two halves of different pairs are refused)', () => {
    const a = webpush.generateVAPIDKeys();
    const b = webpush.generateVAPIDKeys();
    assert.equal(vapidPairMatches(a.publicKey, a.privateKey), true);
    assert.equal(vapidPairMatches(a.publicKey, b.privateKey), false);
    assert.equal(vapidPairMatches(a.publicKey, 'not a key'), false);
  });

  test('a test from this device says what really happened: sent, gone (forgotten), refused, or not set up', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    const test = (endpoint?: string) => {
      t.tick(1); // past the 30 s gap between tests
      return request(t.app).post('/v1/push/test').set('authorization', buyer.auth).send(endpoint === undefined ? {} : { endpoint });
    };
    const ok = (await t.subscribe(buyer.auth)).body.endpoint as string;
    const gone = (await t.subscribe(buyer.auth)).body.endpoint as string;
    const broken = (await t.subscribe(buyer.auth)).body.endpoint as string;
    t.sender!.gone.add(gone);
    t.sender!.broken.add(broken);

    const sent = await test(ok);
    assert.deepEqual(sent.body, { sent: 1, result: 'sent' });
    assert.equal(t.sender!.sent.length, 1, 'only this device, not every device of the person');
    assert.deepEqual((await test(gone)).body, { sent: 0, result: 'gone' });
    assert.ok(!(await t.repos.push.listForUser(buyer.id)).some((d) => d.endpoint === gone), 'a gone device is forgotten');
    assert.deepEqual((await test(broken)).body, { sent: 0, result: 'refused' });
    const unknown = await test('https://fcm.googleapis.com/fcm/send/never-saved');
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.code, 'device_unknown');
    // Older app versions send no endpoint: every device, as before.
    assert.equal((await test()).body.sent, 1);
  });

  test('with no VAPID keys the server says alerts are off', async () => {
    const t = await setup(null);
    const buyer = await t.account('buyer@example.com', 'buyer');
    assert.equal((await request(t.app).get('/v1/push/key')).status, 503);
    assert.equal((await t.subscribe(buyer.auth)).body.code, 'push_off');
  });
});

describe('alerts when food is posted', () => {
  test('within each device\'s own radius only (3 km vs 8 km), never the poster', async () => {
    const t = await setup();
    const near = await t.account('near@example.com', 'buyer');
    const far = await t.account('far@example.com', 'buyer');
    const wide = await t.account('wide@example.com', 'buyer');
    await t.subscribe(near.auth, { location: north(2), radiusKm: 3 });
    await t.subscribe(far.auth, { location: north(6), radiusKm: 3 });
    await t.subscribe(wide.auth, { location: north(6), radiusKm: 8 });
    const poster = await t.account('poster@example.com', 'buyer');
    await t.subscribe(poster.auth);
    const sent = await notifyNearby(t.deps, t.listing({ ownerId: poster.id }));
    assert.equal(sent, 2);
    const to = t.sender!.sent.map((s) => s.message.body);
    assert.equal(to.length, 2);
    assert.ok(to.every((body) => body.startsWith('Veg thali · ') && body.endsWith(' · Sector 15')));
  });

  test('donations reach verified NGOs only; sales reach buyers and NGOs; veg-only is respected', async () => {
    const t = await setup();
    const ngo = await t.account('ngo@example.com', 'ngo', { verificationStatus: 'verified' });
    const pendingNgo = await t.account('pending@example.com', 'ngo', { verificationStatus: 'pending' });
    const buyer = await t.account('buyer@example.com', 'buyer');
    const vegBuyer = await t.account('veg@example.com', 'buyer');
    await t.subscribe(ngo.auth, { donations: true, sales: true });
    await t.subscribe(pendingNgo.auth, { donations: true, sales: false });
    await t.subscribe(buyer.auth);
    await t.subscribe(vegBuyer.auth, { vegOnly: true });
    assert.equal(await notifyNearby(t.deps, t.listing({ kind: 'donation', price: 0 })), 1, 'donation: only the verified NGO');
    t.tick(11);
    assert.equal(await notifyNearby(t.deps, t.listing({ foodType: 'nonveg' })), 2, 'non-veg sale: NGO and buyer, not the veg-only buyer');
  });

  test('one alert per device per 10 minutes, however much is posted', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    await t.subscribe(buyer.auth);
    assert.equal(await notifyNearby(t.deps, t.listing()), 1);
    t.tick(5);
    assert.equal(await notifyNearby(t.deps, t.listing()), 0);
    t.tick(6);
    assert.equal(await notifyNearby(t.deps, t.listing()), 1);
  });

  test('many devices are all reached (10 at a time); one failing does not stop the rest, and is kept', async (ctx) => {
    const logged = ctx.mock.method(console, 'error', () => {});
    const t = await setup();
    const devices: { userId: string; endpoint: string }[] = [];
    for (let i = 0; i < 25; i += 1) {
      const buyer = await t.account(`buyer${i}@example.com`, 'buyer');
      devices.push({ userId: buyer.id, endpoint: (await t.subscribe(buyer.auth)).body.endpoint });
    }
    const failing = devices[7]!;
    t.sender!.broken.add(failing.endpoint);
    assert.equal(await notifyNearby(t.deps, t.listing()), 24);
    assert.deepEqual(new Set(t.sender!.sent.map((s) => s.target.endpoint)), new Set(devices.filter((d) => d !== failing).map((d) => d.endpoint)));
    assert.equal(logged.mock.callCount(), 1, 'the failure is logged (status and host only)');
    assert.equal((await t.repos.push.listForUser(failing.userId)).length, 1, 'only "gone" devices are forgotten');
  });

  test('a device the push service says is gone (410) is forgotten', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    const gone = (await t.subscribe(buyer.auth)).body.endpoint;
    t.sender!.gone.add(gone);
    assert.equal(await notifyNearby(t.deps, t.listing()), 0);
    assert.equal((await t.repos.push.listForUser(buyer.id)).length, 0);
  });

  test('in the device\'s language, with only public facts (no address), opening the listing', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    await t.subscribe(buyer.auth, { language: 'hi', location: north(1.234) });
    const l = t.listing();
    await notifyNearby(t.deps, l);
    const message = t.sender!.sent[0]?.message;
    assert.equal(message?.title, PUSH_TEXT.hi.sale);
    assert.equal(message?.url, `/listing/${l.id}`);
    // The device's point is stored rounded (~1 km), so only the format is fixed: one decimal, in Hindi.
    assert.match(message?.body ?? '', /^Veg thali · \d+\.\d किमी · Sector 15$/);
  });

  test('posting food through the route alerts devices nearby (after answering the poster)', async () => {
    const t = await setup();
    const buyer = await t.account('buyer@example.com', 'buyer');
    await t.subscribe(buyer.auth);
    const biz = await t.account('biz@example.com', 'business', { verificationStatus: 'verified', fssaiNumber: '12345678901234' });
    const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).toString('base64')}`;
    const photo = (await request(t.app).post('/v1/media/photo').set('authorization', biz.auth).send({ image: PNG })).body.url;
    const posted = await request(t.app)
      .post('/v1/listings')
      .set('authorization', biz.auth)
      .send({ kind: 'sale', title: 'Paneer rice', foodType: 'veg', allergens: [], temperature: 'hot', packed: true, quantity: 5, price: 60, originalPrice: 150, cookedAt: inHours(-1), availableUntil: inHours(4), pickupUntil: inHours(3), area: 'Sector 15', address: 'Shop 4', location: HERE, photos: [photo] });
    assert.equal(posted.status, 201);
    for (let i = 0; i < 50 && t.sender!.sent.length === 0; i += 1) await new Promise((r) => setTimeout(r, 10));
    assert.equal(t.sender!.sent.length, 1);
    assert.equal(t.sender!.sent[0]?.message.url, `/listing/${posted.body.id}`);
  });
});

describe('signing out everywhere', () => {
  test('"log out on all devices", or a password reset, turns off that person\'s alerts on every device, nobody else\'s', async () => {
    const t = await setup();
    const priya = await t.account('priya@example.com', 'buyer');
    const asha = await t.account('asha@example.com', 'buyer');
    await t.subscribe(priya.auth);
    await t.subscribe(priya.auth);
    await t.subscribe(asha.auth);
    assert.equal((await request(t.app).post('/v1/auth/logout-all').set('authorization', priya.auth)).status, 204);
    assert.equal((await t.repos.push.listForUser(priya.id)).length, 0);
    assert.equal((await t.repos.push.listForUser(asha.id)).length, 1);

    await request(t.app).post('/v1/auth/forgot-password').send({ email: 'asha@example.com' });
    const code = /\b(\d{6})\b/.exec(t.mailer.latestTo('asha@example.com')?.text ?? '')?.[1];
    assert.ok(code, 'a reset code was emailed');
    const reset = await request(t.app).post('/v1/auth/reset-password').send({ email: 'asha@example.com', code, password: 'a-brand-new-password' });
    assert.equal(reset.status, 200);
    assert.equal((await t.repos.push.listForUser(asha.id)).length, 0);
  });
});

describe('alert text', () => {
  test('every language has every message', () => {
    const keys = (lang: keyof typeof PUSH_TEXT) => Object.keys(PUSH_TEXT[lang]).sort();
    assert.deepEqual(keys('hi'), keys('en'));
    for (const lang of ['en', 'hi'] as const) for (const value of Object.values(PUSH_TEXT[lang])) assert.ok(value.trim().length > 0);
  });
});

/**
 * Decrypts a Web Push body as a browser does (RFC 8291, aes128gcm). Written
 * here from the RFC, not with the library that encrypted it.
 */
function decryptPush(body: Buffer, device: crypto.ECDH, auth: Buffer): string {
  const salt = body.subarray(0, 16);
  const keyLength = body.readUInt8(20);
  const serverKey = body.subarray(21, 21 + keyLength);
  const sealed = body.subarray(21 + keyLength);
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), device.getPublicKey(), serverKey]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', device.computeSecret(serverKey), auth, info, 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(sealed.subarray(-16));
  const padded = Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
  let end = padded.length - 1;
  while (end > 0 && padded[end] === 0) end -= 1;
  assert.equal(padded[end], 2, 'a single record ends with the 0x02 delimiter');
  return padded.subarray(0, end).toString('utf8');
}

/** Checks a VAPID header (RFC 8292): an ES256 token signed by `publicKey`. */
function readVapid(authorization: string, publicKey: string) {
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(authorization);
  assert.ok(match, authorization);
  const [, header = '', claims = '', signature = '', k = ''] = match;
  const raw = Buffer.from(publicKey, 'base64url');
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
  return {
    k,
    signedByUs: crypto.verify('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')),
    header: JSON.parse(Buffer.from(header, 'base64url').toString()) as { alg: string },
    claims: JSON.parse(Buffer.from(claims, 'base64url').toString()) as { aud: string; sub: string; exp: number },
  };
}

describe('what goes to the push service', () => {
  test('a real Web Push request: only that device can read it, signed with our key, urgent, newest replaces older', () => {
    const vapid = webpush.generateVAPIDKeys();
    const config = { publicKey: vapid.publicKey, privateKey: vapid.privateKey, subject: 'https://app.annapurna.my.id' };
    const device = crypto.createECDH('prime256v1');
    device.generateKeys();
    const auth = crypto.randomBytes(16);
    const target = { endpoint: 'https://fcm.googleapis.com/fcm/send/device-x', keys: { p256dh: device.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } };
    const message: PushMessage = { title: 'Food on sale near you', body: 'Veg thali · 1.3 km · Sector 15', url: '/listing/abc', tag: 'listing-abc' };
    const { payload, options } = pushRequest(config, message, 600);
    const sent = webpush.generateRequestDetails(target, payload, options);

    assert.deepEqual(JSON.parse(decryptPush(sent.body, device, auth)), message);
    const stranger = crypto.createECDH('prime256v1');
    stranger.generateKeys();
    assert.throws(() => decryptPush(sent.body, stranger, auth), 'another device cannot read it');

    assert.equal(sent.headers['Content-Encoding'], 'aes128gcm');
    assert.equal(String(sent.headers.TTL), '600');
    assert.equal(sent.headers.Topic, 'nearby');
    assert.equal(sent.headers.Urgency, 'high');
    assert.equal((sent as { timeout?: number }).timeout, 10_000);

    const token = readVapid(String(sent.headers.Authorization), config.publicKey);
    assert.ok(token.signedByUs);
    assert.equal(token.k, config.publicKey);
    assert.equal(token.header.alg, 'ES256');
    assert.equal(token.claims.aud, 'https://fcm.googleapis.com');
    assert.equal(token.claims.sub, config.subject);
    const nowSeconds = Date.now() / 1000;
    assert.ok(token.claims.exp > nowSeconds && token.claims.exp <= nowSeconds + 24 * 3600, 'expires within 24 hours (RFC 8292)');

    const testAlert = pushRequest(config, { ...message, url: '/discover', tag: 'test' }, 300).options;
    assert.equal(testAlert.urgency, 'normal');
    assert.equal(testAlert.topic, 'test');
  });
});

describe('order notifications', () => {
  test('every role may hear about its own orders; food nearby only buyers and NGOs', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business', { verificationStatus: 'verified' });
    assert.equal((await t.subscribe(biz.auth, { sales: false, orders: true })).status, 201);
    assert.equal((await t.subscribe(biz.auth, { sales: true })).status, 403);
    assert.equal((await t.subscribe(biz.auth, { sales: false, orders: false })).body.code, 'nothing_chosen');
  });

  test('the business hears of a reservation and a cancellation; the claimant of a withdrawal, the end, and one reminder; never the code', async () => {
    const t = await setup();
    const biz = await t.account('biz@example.com', 'business', { verificationStatus: 'verified', fssaiNumber: '12345678901234' });
    const buyer = await t.account('priya@example.com', 'buyer', { name: 'Priya' });
    const silent = await t.account('silent@example.com', 'buyer');
    await t.subscribe(biz.auth, { sales: false, orders: true });
    await t.subscribe(buyer.auth, { orders: true });
    await t.subscribe(silent.auth, { orders: false });

    const events: OrderEvent[] = [];
    const deps = { repos: t.repos, now: () => new Date(), onOrderEvent: (e: OrderEvent) => events.push(e) };
    const owner = { id: biz.id, name: 'Sharma Dhaba', accountType: 'business' as const };
    const input = {
      title: 'Veg thali', category: 'other', quantity: 6, unit: 'servings', kind: 'sale' as const, price: 60, originalPrice: 150,
      location: HERE, area: 'Sector 15', fulfilment: 'pickup' as const, availableUntil: inHours(4), pickupUntil: inHours(3),
    };
    const priya = (await t.repos.users.findById(buyer.id))!;
    const listing = await t.repos.listings.create(owner, input as never);
    const claim = await claimListing(deps, priya, listing.id, 2);

    assert.equal(events.at(-1)?.kind, 'reserved');
    assert.equal(await notifyOrder(t.deps, events.at(-1)!), 1, "the business's device");
    const reserved = t.sender!.sent.at(-1)!;
    assert.equal(reserved.message.title, 'New reservation');
    assert.equal(reserved.message.body, 'Priya reserved 2 of Veg thali.');
    assert.ok(!JSON.stringify(reserved.message).includes(claim.pickupCode!), 'never the pickup code');

    await cancelClaim(deps, priya, claim.id);
    assert.equal(events.at(-1)?.kind, 'cancelledByClaimant');
    await notifyOrder(t.deps, events.at(-1)!);
    assert.equal(t.sender!.sent.at(-1)!.message.title, 'Reservation cancelled');

    const again = await claimListing(deps, priya, listing.id, 1);
    await withdrawListing(deps, biz.id, listing.id);
    const withdrawn = events.at(-1)!;
    assert.equal(withdrawn.kind, 'cancelledForClaimant');
    assert.equal(withdrawn.claim.id, again.id);
    await notifyOrder(t.deps, withdrawn);
    assert.equal(t.sender!.sent.at(-1)!.message.body, 'Sharma Dhaba withdrew Veg thali. Please do not go to collect it.');
    assert.equal(t.sender!.sent.at(-1)!.target.endpoint, (await t.repos.push.listForUser(buyer.id))[0]!.endpoint, "to Priya's device");

    // Reminder once (two sweeps), then the end once the time has passed.
    const second = await t.repos.listings.create(owner, input as never);
    await claimListing(deps, priya, second.id, 1);
    const soon = () => new Date(Date.now() + 2.6 * 3_600_000); // 24 min before the 3 h pickup deadline
    const before = events.length;
    // Two sweeps at the same moment (two server instances, or a slow one): one reminder.
    await Promise.all([sweepExpiredClaims({ ...deps, now: soon }), sweepExpiredClaims({ ...deps, now: soon })]);
    await sweepExpiredClaims({ ...deps, now: soon });
    assert.deepEqual(events.slice(before).map((e) => e.kind), ['reminder']);
    await sweepExpiredClaims({ ...deps, now: () => new Date(Date.now() + 3.2 * 3_600_000) });
    assert.equal(events.at(-1)?.kind, 'cancelledForClaimant');
    assert.equal((events.at(-1) as { why: string }).why, 'expired');

    // A device that turned order notifications off hears nothing.
    const silentEvent = { kind: 'reminder' as const, claim: { ...claim, claimantId: silent.id } };
    assert.equal(await notifyOrder(t.deps, silentEvent), 0);
  });

  test('order texts exist in every language', () => {
    for (const key of ['reservedTitle', 'reservedBody', 'withdrawnBody', 'expiredBody', 'reminderBody'] as const) {
      assert.ok(PUSH_TEXT.en[key] && PUSH_TEXT.hi[key], key);
    }
  });
});

describe('refusal notice', () => {
  test('the business hears the reason in its language, and whether the listing was taken down', async () => {
    const { orderMessage } = await import('../src/services/push/messages.js');
    const claim = { id: 'c1', quantity: 2, listingTitle: 'Dal', area: 'Sector 15', claimantName: 'Meena', ownerName: 'Sharma', refusal: { reason: 'smells_off' } } as never;
    assert.equal(orderMessage('en', { kind: 'refused', claim, takenDown: true }).body, 'Meena refused Dal: smells off. The listing was taken down and other pickups cancelled.');
    assert.match(orderMessage('hi', { kind: 'refused', claim, takenDown: false }).body, /बदबू आ रही है/);
  });
});
