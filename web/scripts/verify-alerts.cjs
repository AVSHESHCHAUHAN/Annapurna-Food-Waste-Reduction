/**
 * Nearby-food alerts against a REAL local server (Web Push), 16 checks:
 * a buyer turns alerts on (and off, and on) from the profile page, a
 * business posts food nearby, the server sends to the buyer's push service,
 * the app's service worker shows the alert and points it at the listing,
 * and logging out turns alerts off on that device. The card is honest:
 * unsaved changes are flagged, a test to a device the push service no
 * longer knows says so, and a device subscribed with older server keys is
 * shown as needing "Turn on again" (then renewed with the current key).
 *
 * A test browser cannot get a real push subscription (that needs Google's
 * servers behind Chrome), so the device is a stand-in with real encryption
 * keys and a made-up FCM address. The server really sends to Google's FCM
 * (this machine needs internet access to fcm.googleapis.com); FCM answers
 * that the device does not exist (410), and the server must forget it. The
 * alert itself is then handed to the service worker through Chrome's
 * DevTools protocol. Everything else is the real app and server.
 * (Encryption and the VAPID signature are checked in server/tests/push.test.ts.)
 *
 *   npx web-push generate-vapid-keys --json        # throwaway keys, this test only
 *   cd server && EMAIL_PROVIDER=log DOCUMENTS_PROVIDER=memory ADMIN_EMAILS=boss@example.com \
 *     VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… npm run dev > /tmp/annapurna-server.log 2>&1
 *   cd web && VITE_API_URL=http://localhost:4000 npm run build && npm run preview
 *   SERVER_LOG=/tmp/annapurna-server.log node scripts/verify-alerts.cjs [screenshot-dir]
 *
 * Restart the server between runs.
 */
const { chromium } = require('playwright');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(process.cwd(), 'verify-output');
fs.mkdirSync(OUT, { recursive: true });
const LOG = process.env.SERVER_LOG || '/tmp/annapurna-server.log';
const BASE = (process.env.VERIFY_URL || 'http://localhost:8900').replace(/\/$/, '');
const API = 'http://localhost:4000';
const results = [];
const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
const lastCode = (email) => {
  const parts = fs.readFileSync(LOG, 'utf8').split(`[email to ${email}]`);
  const m = parts[parts.length - 1].match(/\b(\d{6})\b/);
  return parts.length > 1 && m ? m[1] : null;
};
const GEO = { latitude: 28.4089, longitude: 77.3178 };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALElEQVR4nO3NMQ0AAAgDsPnBCP4/3CADjib9m+k6EbFYLBaLxWKxWCwW/40XVl8Um9lhDlgAAAAASUVORK5CYII=', 'base64');

// The stand-in device: a real P-256 key and auth secret, so the server's
// encryption runs for real; the address looks like Chrome's.
const ecdh = crypto.createECDH('prime256v1');
ecdh.generateKeys();
const DEVICE = {
  endpoint: `https://fcm.googleapis.com/fcm/send/test-device-${Date.now()}`,
  keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') },
};

async function phone(browser, withDevice) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN', geolocation: GEO, permissions: ['geolocation', 'notifications'] });
  if (withDevice) {
    // Like a real browser, the subscription (and the server key it was made
    // with) outlives a page load.
    await ctx.addInitScript((device) => {
      const KEY = 'test.pushSubscribedWith';
      const make = (key) => ({
        endpoint: device.endpoint,
        options: { applicationServerKey: Uint8Array.from(atob(key), (c) => c.charCodeAt(0)).buffer },
        toJSON: () => device,
        unsubscribe: async () => (localStorage.removeItem(KEY), true),
      });
      PushManager.prototype.getSubscription = async () => (localStorage.getItem(KEY) ? make(localStorage.getItem(KEY)) : null);
      PushManager.prototype.subscribe = async ({ applicationServerKey }) => {
        const key = btoa(String.fromCharCode(...new Uint8Array(applicationServerKey)));
        localStorage.setItem(KEY, key);
        return make(key);
      };
    }, DEVICE);
  }
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(BASE + '/');
  await page.waitForURL('**/language');
  await page.locator('main button').last().click();
  return { ctx, page };
}

async function signUp(page, { type, name, business, email }) {
  await page.goto(BASE + '/signup');
  if (type) await page.getByLabel(type).check();
  await page.getByLabel('Your name').fill(name);
  if (business) await page.getByLabel('Business name').fill(business);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('longenough1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/verify');
  await page.waitForTimeout(300);
  await page.getByLabel('6-digit code').fill(lastCode(email));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.waitForURL((u) => !u.pathname.endsWith('/verify'));
}

/** The server's list of this person's devices (the page's own session cookie gets a token). */
async function devicesOf(page) {
  return page.evaluate(async (api) => {
    const { token } = await (await fetch(api + '/v1/auth/refresh', { method: 'POST', credentials: 'include' })).json();
    return (await (await fetch(api + '/v1/push/subscriptions', { headers: { authorization: `Bearer ${token}` } })).json()).items;
  }, API);
}

(async () => {
  // Full Chromium in new headless mode: the default headless shell reports
  // notifications as denied whatever the test grants.
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    // 1. A buyer turns alerts on, off, and on again
    const { ctx: buyerCtx, page: buyer } = await phone(browser, true);
    await signUp(buyer, { name: 'Priya', email: 'priya@example.com' });
    await buyer.goto(BASE + '/account');
    const card = buyer.locator('section', { has: buyer.getByRole('heading', { name: 'Notifications' }) });
    await card.getByRole('button', { name: 'Turn on alerts' }).waitFor();
    check('Profile page has the Notifications card for a buyer: orders, food near me (sales only, no donations choice)', (await card.getByText('My orders and pickups').isVisible()) && (await card.getByText('Food for sale near you.').isVisible()) && (await card.getByLabel('Donations (free, for NGOs)').count()) === 0);
    await card.getByRole('button', { name: '5 km' }).click();
    await card.getByRole('button', { name: 'Turn on alerts' }).click();
    await card.getByText('Alerts are on. You will hear', { exact: false }).waitFor({ timeout: 8000 }).catch(() => {});
    await buyer.screenshot({ path: OUT + '/alerts-1-on.png', fullPage: true });
    let devices = await devicesOf(buyer);
    check('Turned on: the server keeps this device with 5 km and sales', devices?.length === 1 && devices[0].endpoint === DEVICE.endpoint && devices[0].radiusKm === 5 && devices[0].sales === true, JSON.stringify(devices));
    const { publicKey } = await (await fetch(API + '/v1/push/key')).json();
    const usedKey = await buyer.evaluate(() => localStorage.getItem('test.pushSubscribedWith'));
    check('The device subscribed with the server\'s public key (else every alert would be refused)', usedKey && Buffer.from(usedKey, 'base64').equals(Buffer.from(publicKey, 'base64url')), `${usedKey} vs ${publicKey}`);

    await card.getByRole('button', { name: 'Turn off alerts' }).click();
    await card.getByText('Alerts are off for this device.').waitFor({ timeout: 8000 }).catch(() => {});
    devices = await devicesOf(buyer);
    const stillSubscribed = await buyer.evaluate(() => localStorage.getItem('test.pushSubscribedWith'));
    check('Turned off: the server forgets this device and the browser drops its subscription', devices?.length === 0 && !stillSubscribed, JSON.stringify({ devices, stillSubscribed }));
    await card.getByRole('button', { name: 'Turn on alerts' }).click();
    await card.getByText('Alerts are on. You will hear', { exact: false }).waitFor({ timeout: 8000 });
    devices = await devicesOf(buyer);
    if (devices?.length !== 1) throw new Error('turning alerts on again did not register the device: ' + JSON.stringify(devices));
    const saveBtn = card.getByRole('button', { name: 'Save changes' });
    const savedDisabled = await saveBtn.isDisabled();
    await card.getByRole('button', { name: '8 km' }).click();
    const flagged = await card.getByText('You have changes that are not saved yet.').isVisible();
    const enabledAfter = await saveBtn.isEnabled();
    await card.getByRole('button', { name: '5 km' }).click();
    check('Settings: "Save changes" only once something changed, and unsaved changes are flagged', savedDisabled && flagged && enabledAfter && (await saveBtn.isDisabled()), JSON.stringify({ savedDisabled, flagged, enabledAfter }));

    // The test alert really goes to the push service. This stand-in device is unknown to Google's FCM (410):
    // the card must say the device stopped working, not "Test sent".
    await card.getByRole('button', { name: 'Send a test alert' }).click();
    await card.getByText('Notifications stopped working on this device', { exact: false }).waitFor({ timeout: 15000 }).catch(() => {});
    devices = await devicesOf(buyer);
    check('A test to a device the push service no longer knows says so (no false "Test sent"), and offers "Turn on again"', (await card.getByRole('button', { name: 'Turn on again' }).isVisible()) && !(await card.getByText('Sent. It should appear', { exact: false }).count()) && devices.length === 0, JSON.stringify(devices));
    await buyer.screenshot({ path: OUT + '/alerts-1b-renew.png', fullPage: true });

    // Subscribed with older server keys (the keys were changed): the card must not claim "On".
    await card.getByRole('button', { name: 'Turn on again' }).click();
    await card.getByText('Alerts are on. You will hear', { exact: false }).waitFor({ timeout: 8000 });
    await buyer.evaluate(() => localStorage.setItem('test.pushSubscribedWith', btoa(String.fromCharCode(4, ...Array.from({ length: 64 }, (_, i) => i)))));
    await buyer.reload();
    await card.getByRole('button', { name: 'Turn on again' }).waitFor({ timeout: 8000 }).catch(() => {});
    const renewShown = (await card.getByRole('button', { name: 'Turn on again' }).isVisible()) && !(await card.getByRole('button', { name: 'Send a test alert' }).count());
    await card.getByRole('button', { name: 'Turn on again' }).click();
    await card.getByText('Alerts are on. You will hear', { exact: false }).waitFor({ timeout: 8000 }).catch(() => {});
    const renewedWith = await buyer.evaluate(() => localStorage.getItem('test.pushSubscribedWith'));
    devices = await devicesOf(buyer);
    check('A device subscribed with old server keys shows "Turn on again", and is renewed with the current key', renewShown && renewedWith && Buffer.from(renewedWith, 'base64').equals(Buffer.from(publicKey, 'base64url')) && devices.length === 1, JSON.stringify({ renewShown, devices: devices.length }));

    // 2. A business posts food nearby
    const { page: biz } = await phone(browser, false);
    await signUp(biz, { type: 'Share food as a business', name: 'Ramesh', business: 'Sharma Dhaba', email: 'boss@example.com' });
    await biz.goto(BASE + '/get-verified');
    await biz.getByLabel('FSSAI licence number (14 digits)').fill('12345678901234');
    await biz.locator('#document').setInputFiles({ name: 'l.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 licence') });
    await biz.getByRole('button', { name: 'Send for checking' }).click();
    await biz.waitForURL('**/account');
    await biz.goto(BASE + '/admin');
    await biz.getByRole('button', { name: 'Approve' }).click();
    await biz.getByText('Sharma Dhaba is verified.').waitFor();
    const logBefore = fs.readFileSync(LOG, 'utf8').length;
    await biz.goto(BASE + '/account');
    const bizCard = biz.locator('section', { has: biz.getByRole('heading', { name: 'Notifications' }) });
    await bizCard.getByText('My orders and pickups').waitFor({ timeout: 8000 }).catch(() => {});
    check('A business gets the Notifications card for its orders, without "Food posted near me"', (await bizCard.getByText('My orders and pickups').isVisible()) && (await bizCard.getByText('Food posted near me').count()) === 0);
    await biz.goto(BASE + '/post');
    await biz.getByLabel('Sale').check();
    await biz.getByLabel('What food is it?').fill('Veg thali boxes');
    await biz.locator('#post-photos').setInputFiles({ name: 'food.png', mimeType: 'image/png', buffer: PNG });
    await biz.locator('img[src^="data:image/jpeg"]').first().waitFor();
    await biz.getByLabel('How many servings?').fill('6');
    await biz.getByLabel('Original price per serving (₹)').fill('150');
    await biz.getByLabel('Your price per serving (₹)').fill('70');
    await biz.getByLabel('Area').fill('Sector 15, Faridabad');
    await biz.getByLabel('Full pickup address').fill('Shop 4, Sector 15 market');
    await biz.getByRole('button', { name: 'Use my current location' }).click(); await biz.getByText('Set from your phone', { exact: false }).waitFor();
    for (const box of await biz.locator('fieldset', { hasText: 'Food safety checklist' }).locator('input[type=checkbox]').all()) await box.check();
    await biz.getByRole('button', { name: 'Post food' }).last().click();
    await biz.waitForURL('**/dashboard?posted=1');
    check('The business posts as usual (alerts never hold it up)', true);
    // The server sends to the device's push service. Google's FCM answers
    // that this made-up device does not exist (410), so the server forgets
    // it: the device disappearing proves the alert really went out to FCM.
    for (let i = 0; i < 40 && devices.length; i += 1) {
      await buyer.waitForTimeout(250);
      devices = await devicesOf(buyer);
    }
    const problems = fs.readFileSync(LOG, 'utf8').slice(logBefore).split('\n').filter((l) => l.includes('[push]'));
    check('The server sent the alert to the buyer\'s push service (Google FCM); FCM said "no such device" (410) and the server forgot it', devices.length === 0 && !problems.length, JSON.stringify({ devices, problems }));
    const listingId = await biz.evaluate(async (api) => {
      const t = (await (await fetch(api + '/v1/auth/refresh', { method: 'POST', credentials: 'include' })).json()).token;
      return (await (await fetch(api + '/v1/listings/mine', { headers: { authorization: `Bearer ${t}` } })).json()).items[0].id;
    }, API);

    // 3. The profile is honest about it
    await buyer.goto(BASE + '/account');
    await card.getByRole('button', { name: 'Turn on again' }).waitFor({ timeout: 8000 }).catch(() => {});
    check('The profile then shows alerts as stopped on this device, with "Turn on again" (no false "on")', (await card.getByRole('button', { name: 'Turn on again' }).isVisible()) && (await card.getByText('Notifications stopped working on this device', { exact: false }).isVisible()) && !(await card.getByRole('button', { name: 'Send a test alert' }).count()));

    // 4. The service worker shows an alert (handed over as a push would be)
    await buyer.goto(BASE + '/discover');
    await buyer.evaluate(async () => navigator.serviceWorker.ready);
    const cdp = await buyerCtx.newCDPSession(buyer);
    await cdp.send('ServiceWorker.enable');
    const registrationId = await new Promise((resolve) => {
      cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId));
      setTimeout(() => resolve(null), 5000);
    });
    const origin = new URL(BASE).origin;
    const message = { title: 'Food on sale near you', body: 'Veg thali boxes · 0.3 km · Sector 15, Faridabad', url: `/listing/${listingId}`, tag: `listing-${listingId}` };
    await cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId: String(registrationId), data: JSON.stringify(message) });
    let shown = [];
    for (let i = 0; i < 20 && !shown.length; i += 1) {
      await buyer.waitForTimeout(250);
      shown = await buyer.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, url: n.data && n.data.url })));
    }
    check('The phone shows the alert, with the food, distance and area', shown[0]?.title === message.title && shown[0]?.body === message.body, JSON.stringify(shown));
    check('A tap opens that listing (and only our own pages)', shown[0]?.url === `/listing/${listingId}`, JSON.stringify(shown));
    // A hostile address in a payload is never followed.
    await cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId: String(registrationId), data: JSON.stringify({ title: 'x', body: 'y', url: 'https://evil.example/', tag: 'evil' }) });
    await buyer.waitForTimeout(800);
    const evil = await buyer.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications({ tag: 'evil' })).map((n) => n.data && n.data.url));
    check('An outside address in an alert is replaced by the app\'s own page', evil[0] === '/discover', JSON.stringify(evil));

    // 5. Logging out turns alerts off on this device (a shared phone)
    await buyer.goto(BASE + '/account');
    await card.getByRole('button', { name: 'Turn on again' }).click();
    await card.getByText('Alerts are on. You will hear', { exact: false }).waitFor({ timeout: 8000 });
    const beforeLogout = (await devicesOf(buyer)).length;
    await buyer.getByRole('button', { name: 'Log out', exact: true }).click();
    await buyer.waitForURL('**/login');
    const keptLocally = await buyer.evaluate(() => localStorage.getItem('test.pushSubscribedWith'));
    await buyer.getByLabel('Email').fill('priya@example.com');
    await buyer.getByLabel('Password', { exact: true }).fill('longenough1');
    await buyer.getByRole('button', { name: 'Log in', exact: true }).click();
    await buyer.waitForURL((u) => !u.pathname.endsWith('/login'));
    const keptOnServer = await devicesOf(buyer);
    check('Logging out turns alerts off on this device: the browser and the server both drop it', beforeLogout === 1 && !keptLocally && keptOnServer.length === 0, JSON.stringify({ beforeLogout, keptLocally, keptOnServer }));
    check('No script errors', !buyer.errors.length && !biz.errors.length, [...buyer.errors, ...biz.errors].join(' | '));
  } catch (e) {
    check('The run finished', false, String(e).split('\n')[0]);
  }

  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '\n      ' + r.d}`);
  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length || results.length !== 16) process.exitCode = 1;
})();
