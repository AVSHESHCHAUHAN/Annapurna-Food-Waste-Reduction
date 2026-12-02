/**
 * Marketplace against a REAL server (not test data): a business posts food
 * with a photo, a buyer finds and reserves it, the business confirms the
 * handover with the buyer's code, then the thank-you and the impact it
 * adds on the home page; the business profile and the Restaurants search; a 1+1 with a food tag in Super offers; a household donation. 15 checks.
 *
 *   cd server && EMAIL_PROVIDER=log DOCUMENTS_PROVIDER=memory ADMIN_EMAILS=boss@example.com \
 *     npm run dev > /tmp/annapurna-server.log 2>&1
 *   cd web && VITE_API_URL=http://localhost:4000 npm run build && npm run preview
 *   SERVER_LOG=/tmp/annapurna-server.log node scripts/verify-market-live.cjs [screenshot-dir]
 *
 * Restart the server between runs.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(process.cwd(), 'verify-output');
fs.mkdirSync(OUT, { recursive: true });
const LOG = process.env.SERVER_LOG || '/tmp/annapurna-server.log';
const BASE = (process.env.VERIFY_URL || 'http://localhost:8900').replace(/\/$/, '');
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
const lastCode = (email) => { const parts = fs.readFileSync(LOG, 'utf8').split(`[email to ${email}]`); const m = parts[parts.length - 1].match(/\b(\d{6})\b/); return parts.length > 1 && m ? m[1] : null; };
const GEO = { latitude: 28.4089, longitude: 77.3178 };
// A real 40x30 PNG (red), so the phone-side shrink has something to draw.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAALElEQVR4nO3NMQ0AAAgDsPnBCP4/3CADjib9m+k6EbFYLBaLxWKxWCwW/40XVl8Um9lhDlgAAAAASUVORK5CYII=', 'base64');

async function phone(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN', geolocation: GEO, permissions: ['geolocation'] });
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(BASE + '/'); await page.waitForURL('**/language'); await page.locator('main button').last().click();
  return page;
}
async function signUp(page, { type, name, business, email }) {
  await page.goto(BASE + '/signup');
  if (type) await page.getByLabel(type).check();
  await page.getByLabel('Your name').fill(name);
  if (business) await page.getByLabel('Business name').fill(business);
  await page.getByLabel('Email').fill(email); await page.getByLabel('Password', { exact: true }).fill('longenough1');
  await page.getByRole('button', { name: 'Create account' }).click(); await page.waitForURL('**/verify'); await page.waitForTimeout(300);
  await page.getByLabel('6-digit code').fill(lastCode(email)); await page.getByRole('button', { name: 'Confirm' }).click();
}
(async () => {
  const browser = await chromium.launch();
  const biz = await phone(browser);
  await signUp(biz, { type: 'Share food as a business', name: 'Ramesh', business: 'Sharma Dhaba', email: 'boss@example.com' });
  // This business is also the admin (ADMIN_EMAILS): admins start on the admin dashboard.
  await biz.waitForURL('**/admin');
  await biz.getByRole('heading', { name: 'Admin dashboard' }).waitFor({ timeout: 8000 }).catch(() => {});
  await biz.getByRole('heading', { name: 'New accounts, last 7 days' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('An admin lands on the admin dashboard, with the 7-day charts', (await biz.getByRole('heading', { name: 'Admin dashboard' }).isVisible()) && (await biz.getByRole('heading', { name: 'New accounts, last 7 days' }).isVisible()));
  await biz.screenshot({ path: OUT + '/live-admin-dashboard.png', fullPage: true });
  await biz.goto(BASE + '/get-verified'); await biz.getByLabel('FSSAI licence number (14 digits)').fill('12345678901234');
  await biz.locator('#document').setInputFiles({ name: 'l.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 licence') });
  await biz.getByRole('button', { name: 'Send for checking' }).click(); await biz.waitForURL('**/account');
  await biz.getByRole('link', { name: 'Review applications' }).click(); await biz.getByRole('heading', { name: 'Sharma Dhaba' }).waitFor();
  await biz.getByRole('button', { name: 'Approve' }).click(); await biz.getByText('Sharma Dhaba is verified.').waitFor();
  check('Verified through the real admin queue', true);
  // The business profile, through the real form: a wrong GSTIN is refused at its field, then saved.
  await biz.goto(BASE + '/business/profile'); await biz.getByLabel('Business name').waitFor();
  await biz.getByLabel('Type of business').selectOption('restaurant');
  await biz.locator('label', { hasText: 'North Indian' }).click(); await biz.locator('label', { hasText: 'Pure veg' }).click();
  await biz.getByLabel('Full address (shop / building, street)').fill('Shop 4, Sector 15 market');
  await biz.getByLabel('Area / locality').fill('Sector 15'); await biz.getByLabel('City').fill('Faridabad');
  await biz.getByLabel('State').fill('Haryana'); await biz.getByLabel('PIN code').fill('121007');
  await biz.getByRole('button', { name: 'Use my current location' }).click(); await biz.getByText('Set from your phone', { exact: false }).waitFor();
  await biz.getByLabel('Mobile number').fill('98765 43210');
  await biz.getByLabel('GSTIN').fill('27AAPFU0939F1ZW');
  await biz.getByRole('button', { name: 'Save business profile' }).click();
  const gstinRefused = await biz.getByText('That GSTIN is not valid', { exact: false }).isVisible();
  await biz.getByLabel('GSTIN').fill('27AAPFU0939F1ZV');
  await biz.getByRole('button', { name: 'Save business profile' }).click();
  const profileSaved = await biz.getByText('Saved. Your business page is up to date.').waitFor({ timeout: 8000 }).then(() => true, () => false);
  await biz.screenshot({ path: OUT + '/live-business-profile.png', fullPage: true });
  check('Business profile: a wrong GSTIN is refused at its field; the profile saves on the real server', gstinRefused && profileSaved, JSON.stringify({ gstinRefused, profileSaved }));
  await biz.goto(BASE + '/post?kind=sale');
  await biz.getByLabel('What food is it?').fill('Veg thali boxes');
  await biz.locator('#post-photos').setInputFiles({ name: 'food.png', mimeType: 'image/png', buffer: PNG });
  await biz.locator('img[src^="data:image/jpeg"]').first().waitFor();
  await biz.getByLabel('How many plates?').fill('6');
  await biz.getByLabel('Original price per plate (₹)').fill('150'); await biz.getByLabel('Your price per plate (₹)').fill('70');
  await biz.locator('label', { hasText: 'Healthy' }).click(); await biz.getByLabel('1+1').check();
  await biz.getByLabel('Area').fill('Sector 15, Faridabad'); await biz.getByLabel('Full pickup address').fill('Shop 4, Sector 15 market');
  await biz.getByRole('button', { name: 'Use my current location' }).click(); await biz.getByText('Set from your phone', { exact: false }).waitFor();
  for (const box of await biz.locator('fieldset', { hasText: 'Food safety checklist' }).locator('input[type=checkbox]').all()) await box.check();
  await biz.getByRole('button', { name: 'Post for sale' }).click(); await biz.waitForURL('**/dashboard?posted=1');
  await biz.getByText('Veg thali boxes').waitFor({ timeout: 8000 });
  const photoOk = await biz.locator('img[src*="/v1/media/photos/"]').first().evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false);
  check('Posted to the real server; the photo is served by the server', photoOk);
  // Buyer
  const buyer = await phone(browser);
  await signUp(buyer, { name: 'Priya', email: 'priya@example.com' });
  await buyer.waitForURL('**/dashboard'); await buyer.goto(BASE + '/discover'); await buyer.getByText('Veg thali boxes').first().waitFor({ timeout: 8000 });
  check('Buyer finds it nearby on the real server', true);
  const offers = (await buyer.locator('section[aria-labelledby="super-offers"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('Posted as a 1+1 and declared Healthy: it leads Super offers with its badge and tag (real server)', /Veg thali boxes/.test(offers) && /1\+1/.test(offers) && /Healthy/.test(offers), offers.slice(0, 200));
  // Restaurants: the buyer finds the business by name and opens its page (public parts only).
  await buyer.goto(BASE + '/discover?tab=places'); await buyer.getByPlaceholder('Search restaurants, area or city').fill('sharma');
  await buyer.getByRole('link', { name: /Sharma Dhaba/ }).waitFor({ timeout: 8000 }); await buyer.getByRole('link', { name: /Sharma Dhaba/ }).click();
  await buyer.waitForURL('**/b/**'); await buyer.getByText('Veg thali boxes').first().waitFor({ timeout: 8000 });
  const pageText = (await buyer.locator('main').innerText()).replace(/\s+/g, ' ');
  await buyer.screenshot({ path: OUT + '/live-business-page.png', fullPage: true });
  check('Restaurants: found by name; its page shows hours, Pure veg and its live food, never the street address, phone or GSTIN', /Opening hours/.test(pageText) && /Pure veg/.test(pageText) && !/Shop 4|9876543210|27AAPFU0939F1ZV/.test(pageText), pageText.slice(0, 300));
  await buyer.getByText('Veg thali boxes').first().click(); await buyer.waitForURL('**/listing/**');
  check('Exact address hidden before reserving', !(await buyer.getByText('Shop 4, Sector 15 market').count()));
  await buyer.getByRole('button', { name: 'More' }).click();
  await buyer.getByRole('button', { name: /Reserve 2 plates/ }).click(); await buyer.waitForURL('**/orders?new=**');
  await buyer.getByRole('link', { name: 'Get directions' }).waitFor({ timeout: 8000 });
  const code = (await buyer.locator('p.tracking-\\[0\\.3em\\]').first().innerText()).trim();
  check('Reserved: the buyer gets a code, the address and directions', /^\d{4}$/.test(code) && await buyer.getByText('Shop 4, Sector 15 market').isVisible(), code);
  await buyer.screenshot({ path: OUT + '/live-buyer-code.png', fullPage: true });
  // Business confirms
  await biz.goto(BASE + '/orders'); await biz.getByText('Priya').waitFor({ timeout: 8000 });
  await biz.locator('input[inputmode=numeric]').first().fill(code); await biz.getByRole('button', { name: 'Confirm handover' }).click();
  await biz.getByText('Handed over').waitFor({ timeout: 8000 });
  await biz.goto(BASE + '/dashboard'); await biz.getByText('₹126', { exact: true }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Handover confirmed with the code; earnings after the 10% fee (2 x ₹70 = ₹140 -> ₹126)', await biz.getByText('₹126', { exact: true }).isVisible());
  await biz.screenshot({ path: OUT + '/live-dashboard.png', fullPage: true });
  // The buyer, after the handover: a one-time thank-you with an optional ask
  await buyer.goto(BASE + '/orders');
  const thanks = buyer.getByRole('dialog', { name: 'Enjoy your food!' });
  const shown = await thanks.waitFor({ timeout: 8000 }).then(() => true, () => false);
  await buyer.screenshot({ path: OUT + '/live-thanks.png' });
  if (shown) await thanks.getByRole('button', { name: 'Not now' }).click();
  await buyer.reload(); await buyer.getByText('Veg thali boxes').first().waitFor({ timeout: 8000 });
  await buyer.waitForTimeout(500);
  const again = await buyer.getByRole('dialog').count();
  const saved = await buyer.evaluate(() => localStorage.getItem('annapurna.thanked'));
  check('After the handover the buyer is thanked once (and not again after "Not now")', shown && again === 0, JSON.stringify({ shown, again, saved }));
  // Rating the collected pickup: once; it shows on the business page with the first name only.
  await buyer.goto(BASE + '/orders'); await buyer.getByText('How was the food?').waitFor({ timeout: 8000 });
  await buyer.getByRole('radio', { name: '4 out of 5 stars' }).check({ force: true });
  await buyer.getByLabel('A few words (optional)').fill('Fresh and tasty thali');
  await buyer.getByRole('button', { name: 'Send rating' }).click(); await buyer.getByText('You rated it').waitFor({ timeout: 8000 });
  const ratedOnce = (await buyer.getByText('How was the food?').count()) === 0;
  await buyer.goto(BASE + '/discover?tab=places'); await buyer.getByPlaceholder('Search restaurants, area or city').fill('sharma');
  await buyer.getByRole('link', { name: /Sharma Dhaba/ }).click(); await buyer.waitForURL('**/b/**');
  await buyer.getByRole('heading', { name: 'Ratings and reviews' }).waitFor({ timeout: 8000 });
  const reviewText = (await buyer.locator('section[aria-labelledby="business-reviews"]').innerText()).replace(/\s+/g, ' ');
  await buyer.screenshot({ path: OUT + '/live-reviews.png', fullPage: true });
  check('Rating after the handover: sent once; the business page shows 4.0, 1 rating, the words and the first name only', ratedOnce && /4\.0/.test(reviewText) && /1 rating/.test(reviewText) && /Fresh and tasty thali/.test(reviewText) && /Priya/.test(reviewText) && !/Priya [A-Z]/.test(reviewText), reviewText);
  // Refusing at the counter: the buyer reserves again and refuses (too salty); the business sees why.
  await buyer.getByText('Veg thali boxes').first().click(); await buyer.waitForURL('**/listing/**');
  await buyer.getByRole('button', { name: /Reserve 1 plate/ }).click(); await buyer.waitForURL('**/orders?new=**');
  await buyer.getByRole('button', { name: 'Something wrong with the food? Refuse it' }).click();
  await buyer.getByRole('button', { name: 'Refuse the food' }).click();
  const needsReason = await buyer.getByText('Choose a reason.').isVisible();
  await buyer.getByLabel('Too salty').check(); await buyer.getByLabel('What was wrong? (optional)').fill('Very salty dal');
  await buyer.getByRole('button', { name: 'Refuse the food' }).click(); await buyer.getByText('You refused this food: Too salty').waitFor({ timeout: 8000 });
  await biz.goto(BASE + '/orders'); await biz.locator('section[aria-labelledby="history-title"] a', { hasText: 'Refused' }).first().click();
  await biz.waitForURL(/\/orders\/[^/?]+$/); await biz.getByText('Priya refused the food: Too salty').waitFor({ timeout: 8000 });
  const bizSees = await biz.getByText('“Very salty dal”').isVisible();
  await buyer.screenshot({ path: OUT + '/live-refused.png', fullPage: true });
  check('Refusing at pickup: a reason is required; the business sees the reason and the note (real server)', needsReason && bizSees, JSON.stringify({ needsReason, bizSees }));
  // The business's history: the handed-over pickup opens to its full record (never the buyer's code).
  await biz.goto(BASE + '/orders'); await biz.getByRole('heading', { name: 'History' }).waitFor({ timeout: 8000 });
  await biz.locator('section[aria-labelledby="history-title"] a', { hasText: 'Picked up' }).first().click(); await biz.waitForURL(/\/orders\/[^/?]+$/);
  await biz.getByRole('heading', { name: 'The record' }).waitFor({ timeout: 8000 });
  const bizRecord = (await biz.locator('main').innerText()).replace(/\s+/g, ' ');
  await biz.screenshot({ path: OUT + '/live-pickup-detail.png', fullPage: true });
  check('Pickup history (real server): the business opens a finished pickup: who, when picked up, total, the rating, never the code', /Collected by Priya/.test(bizRecord) && /Picked up/.test(bizRecord) && /₹140/.test(bizRecord) && /Their rating/.test(bizRecord) && !bizRecord.includes(code), bizRecord.slice(0, 400));
  await buyer.goto(BASE + '/support?amount=50');
  await buyer.waitForTimeout(800);
  // With no QR file and no bank details set up (this local server), the page
  // says they are coming rather than showing an amount with nowhere to pay.
  const chosenShown = await buyer.getByText('You chose ₹50.', { exact: false }).isVisible();
  const comingSoon = await buyer.getByText('will appear here soon', { exact: false }).isVisible();
  const noSampleOnLive = (await buyer.getByText('HDFC000987').count()) === 0 && (await buyer.getByText('Sample details – do not pay').count()) === 0;
  check('Support page: the amount chosen, or "coming soon" while no payment details are set up; never the sample details on a live build', (chosenShown || comingSoon) && noSampleOnLive, (await buyer.locator('main').innerText()).replace(/\s+/g, ' '));
  // Impact, counted by the server from that handover (2 servings = 0.8 kg): the buyer's own line,
  // and the totals a visitor who is not signed in sees on the home page.
  await buyer.goto(BASE + '/');
  const mine = await buyer.getByText('You saved 0.8 kg this month').waitFor({ timeout: 8000 }).then(() => true, () => false);
  await buyer.locator('#impact-title').scrollIntoViewIfNeeded();
  await buyer.screenshot({ path: OUT + '/live-impact-mine.png' });
  const visitorCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-IN' });
  const visitor = await visitorCtx.newPage();
  await visitor.goto(BASE + '/language'); await visitor.locator('main button').last().click();
  await visitor.goto(BASE + '/');
  const impact = visitor.locator('section[aria-labelledby="impact-title"]');
  await impact.getByText('kg of food saved').waitFor({ timeout: 8000 }).catch(() => {});
  const text = (await impact.innerText()).replace(/\s+/g, ' ');
  await impact.screenshot({ path: OUT + '/live-impact-visitor.png' });
  check('Impact: the buyer sees "You saved 0.8 kg this month"; a visitor sees 0.8 kg, 2 meals, 2 kg CO2 and a 6-month chart', mine && /0\.8 kg of food saved/.test(text) && /2 meals served/.test(text) && /2 kg of CO₂ avoided/.test(text) && (await visitor.locator('#impact-chart').count()) === 1, text);
  await visitorCtx.close();
  // A household donates sealed groceries through the real form; the real server lists it on their home.
  await buyer.goto(BASE + '/donate'); await buyer.getByLabel('Dry groceries').check();
  await buyer.getByLabel('What is it?').fill('Atta 10 kg and sugar 2 kg');
  await buyer.locator('#donate-photos').setInputFiles({ name: 'packs.png', mimeType: 'image/png', buffer: PNG });
  await buyer.locator('img[src^="data:image/jpeg"]').first().waitFor();
  await buyer.getByLabel('How many packs or items?').fill('2'); await buyer.getByLabel('Total weight (kg, roughly)').fill('12');
  await buyer.getByLabel('Best-before date (earliest pack)').fill(new Date(Date.now() + 330 * 60_000 + 90 * 86_400_000).toISOString().slice(0, 10));
  await buyer.getByLabel('Area').fill('Sector 15, Faridabad'); await buyer.getByLabel('Full pickup address').fill('House 9, Sector 15');
  await buyer.getByRole('button', { name: 'Use my current location' }).click(); await buyer.getByText('Set from your phone', { exact: false }).waitFor();
  for (const box of await buyer.locator('#donate-checklist input[type=checkbox]').all()) await box.check();
  await buyer.getByRole('button', { name: 'Post donation' }).click(); await buyer.waitForURL('**/dashboard?donated=1');
  const donationListed = await buyer.getByText('Atta 10 kg and sugar 2 kg', { exact: false }).waitFor({ timeout: 8000 }).then(() => true, () => false);
  await buyer.screenshot({ path: OUT + '/live-home-donation.png', fullPage: true });
  check('A household donates sealed groceries through the real form; the real server lists it on their home', donationListed);
  check('No script errors', !biz.errors.length && !buyer.errors.length, [...biz.errors, ...buyer.errors].join(' | '));
  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '\n      ' + r.d}`);
  const passed = results.filter(r => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
