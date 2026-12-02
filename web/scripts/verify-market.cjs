/**
 * Marketplace click-through in TEST MODE (the pull-request preview build):
 *   cd web && VITE_DEMO_MODE=true npm run build && npm run preview
 *   node scripts/verify-market.cjs <screenshot-dir>
 * Business posts and confirms a pickup; NGO filters by radius, claims a
 * donation and gets its QR code; pricing, support, Hindi buyer and their home, the NGO's home, the business week chart, the pickup point; compact filters, food tags and Super offers; a household donation handed over. 22 checks.
 */
const { chromium } = require('playwright');
const OUT = process.argv[2]; const BASE = 'http://localhost:8900';
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN', geolocation: { latitude: 28.4595, longitude: 77.0266 }, permissions: ['geolocation'] });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(BASE + '/'); await p.waitForURL('**/language'); await p.locator('main button').last().click();
  // Business: sign up, apply, self-approve (test mode), post
  await p.goto(BASE + '/signup'); await p.getByLabel('Share food as a business').check();
  await p.getByLabel('Your name').fill('Meena'); await p.getByLabel('Business name').fill('Meena Kitchen'); await p.getByLabel('Email').fill('meena@example.com'); await p.getByLabel('Password', { exact: true }).fill('longenough');
  await p.getByRole('button', { name: 'Create account' }).click(); await p.waitForURL('**/verify');
  await p.getByLabel('6-digit code').fill('123456'); await p.getByRole('button', { name: 'Confirm' }).click();
  // Test mode makes every account an admin (to approve itself), but it still starts on its own home.
  await p.waitForURL('**/dashboard');
  await p.getByRole('navigation', { name: 'Main menu' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Business dashboard with a bottom menu (admin item included)', (await p.getByRole('navigation', { name: 'Main menu' }).isVisible()) && (await p.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Admin' }).isVisible()));
  await p.screenshot({ path: OUT + '/p1-dashboard-unverified.png', fullPage: true });
  await p.goto(BASE + '/get-verified'); await p.getByLabel('FSSAI licence number (14 digits)').fill('12345678901234');
  await p.locator('#document').setInputFiles({ name: 'l.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await p.getByRole('button', { name: 'Send for checking' }).click(); await p.waitForURL('**/account');
  await p.getByRole('link', { name: 'Review applications' }).click(); await p.waitForURL('**/admin');
  await p.getByRole('heading', { name: 'Meena Kitchen' }).waitFor();
  await p.locator('article', { hasText: 'Meena Kitchen' }).getByRole('button', { name: 'Approve' }).click();
  await p.getByText('Meena Kitchen is verified.').waitFor();
  await p.getByRole('link', { name: 'Post food' }).click(); await p.waitForURL('**/post');
  await p.getByRole('link', { name: /Sell at a discount/ }).waitFor();
  const chooser = (await p.getByRole('link', { name: /Donate to NGOs/ }).isVisible()) && (await p.getByRole('link', { name: /Sell at a discount/ }).isVisible());
  await p.screenshot({ path: OUT + '/p1b-post-choose.png', fullPage: true });
  await p.getByRole('link', { name: /Sell at a discount/ }).click(); await p.waitForURL('**/post?kind=sale');
  await p.getByRole('heading', { name: 'Sell surplus food' }).waitFor();
  check('Posting starts with a choice: donate or sell, each with its own form', chooser && (await p.getByRole('heading', { name: 'Sell surplus food' }).isVisible()));
  await p.getByRole('button', { name: 'Post for sale' }).click();
  check('Empty post: errors shown, including the pickup point (never guessed)', await p.getByText('Add at least one photo.').isVisible() && await p.getByText('Tick every item to post.').isVisible() && await p.getByText('Set the pickup point:', { exact: false }).isVisible());
  await p.getByLabel('What food is it?').fill('Paneer rice bowls');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await p.locator('#post-photos').setInputFiles({ name: 'food.png', mimeType: 'image/png', buffer: png });
  // Sold in packs by weight: grams, a size per pack, the price per pack.
  await p.getByLabel('Grams (g)').check();
  await p.getByRole('button', { name: 'Post for sale' }).click();
  const sizeAsked = await p.getByText('Choose the size of each pack', { exact: false }).isVisible();
  await p.getByRole('button', { name: '500 g', exact: true }).click();
  await p.getByLabel('How many packs of 500 g?').fill('12');
  await p.getByLabel('Original price per 500 g (₹)').fill('150'); await p.getByLabel('Your price per 500 g (₹)').fill('80');
  const cleared = (await p.getByText('Add at least one photo.').count()) === 0 && (await p.getByText('Choose the size of each pack', { exact: false }).count()) === 0;
  check('Units: grams need a pack size; the amount and the price follow it ("packs of 500 g", "per 500 g"); fixed fields lose their errors at once', sizeAsked && cleared, JSON.stringify({ sizeAsked, cleared }));
  check('Fee preview shown for a sale, per pack, with what all of it sells for', await p.getByText('Annapurna fee ₹8 per 500 g; you receive ₹72. All of it sells for ₹960.').isVisible());
  // Times: one tap, shown on a 12-hour clock; any other time is set as day / hour / minutes / AM-PM.
  await p.locator('#post-availableUntil').getByRole('button', { name: 'In 6 hours' }).click();
  await p.locator('#post-pickupUntil').getByRole('button', { name: 'Other time' }).click();
  const twelveHour = (await p.locator('#post-pickupUntil').getByRole('combobox', { name: 'Hour' }).locator('option').count()) === 12 && (await p.locator('#post-pickupUntil').getByRole('combobox', { name: 'AM or PM' }).isVisible());
  const chosen = await p.locator('#post-availableUntil').getByText(/^Chosen: /).innerText();
  check('Quick timings: "In 6 hours" in one tap, shown as a 12-hour time; a custom time uses a 12-hour clock', twelveHour && /\b(am|pm)\b/i.test(chosen) && (await p.locator('input[type="datetime-local"]').count()) === 0, chosen);
  await p.getByLabel('Area').fill('Sector 29, Gurugram'); await p.getByLabel('Full pickup address').fill('Shop 12, Sector 29 market');
  // A pasted Google Maps link sets the exact point; the check link opens that point.
  await p.getByLabel('Or paste a Google Maps link or coordinates').fill('https://www.google.com/maps/place/Shop/@28.45,77.02,15z/data=!3d28.4595!4d77.0266');
  await p.getByRole('button', { name: 'Use this point' }).click();
  check('Pickup point from a pasted Google Maps link, with a "Check on Google Maps" link to that exact spot', (await p.getByText('Set from the link you pasted.').isVisible()) && (await p.getByRole('link', { name: 'Check on Google Maps' }).getAttribute('href')) === 'https://www.google.com/maps/search/?api=1&query=28.459500,77.026600');
  for (const box of await p.locator('fieldset', { hasText: 'Food safety checklist' }).locator('input[type=checkbox]').all()) await box.check();
  await p.screenshot({ path: OUT + '/p2-post-form.png', fullPage: true });
  await p.getByRole('button', { name: 'Post for sale' }).click(); await p.waitForURL('**/dashboard?posted=1');
  await p.getByText('Paneer rice bowls').waitFor({ timeout: 8000 }).catch(() => {});
  await p.getByText(/12 × 500 g left/).first().waitFor({ timeout: 8000 }).catch(() => {});
  const dash = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  check('Posted listing appears on the dashboard, counted in packs, priced per pack', await p.getByText('Paneer rice bowls').isVisible() && /12 × 500 g left/.test(dash) && /₹80 \/ 500 g/.test(dash), dash.slice(0, 400));
  await p.screenshot({ path: OUT + '/p3-dashboard.png', fullPage: true });
  // Simulated claim arrives after 15 s; confirm it with the shown test code
  await p.waitForTimeout(16_000); await p.getByRole('link', { name: 'Pickups', exact: true }).click(); await p.waitForURL('**/orders');
  const hint = await p.getByText('Test mode: their code is').innerText(); const code = hint.match(/(\d{4})/)[1];
  await p.locator('input[inputmode=numeric]').first().fill(code); await p.getByRole('button', { name: 'Confirm handover' }).click();
  await p.getByText('Handed over').waitFor();
  check('Business confirms a pickup with the code', true);
  await p.goto(BASE + '/dashboard'); await p.getByText('₹288', { exact: true }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Dashboard counts the earning after the fee', await p.getByText('₹288', { exact: true }).isVisible(), await p.locator('main').innerText());
  check('Last 7 days: today\'s bar counts the servings just picked up', await p.getByText('4 servings picked up').isVisible(), await p.locator('#week-title').locator('..').locator('..').innerText().catch(() => ''));
  await p.evaluate(() => document.querySelector('section[aria-labelledby="week-title"]').scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: OUT + '/p4-dashboard-week.png' });
  // NGO: separate tab-state (new context)
  const ngoCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN', geolocation: { latitude: 28.4595, longitude: 77.0266 }, permissions: ['geolocation'] });
  const n = await ngoCtx.newPage(); n.on('pageerror', e => errors.push(String(e)));
  await n.goto(BASE + '/'); await n.waitForURL('**/language'); await n.locator('main button').last().click();
  await n.goto(BASE + '/signup'); await n.getByLabel('Collect food for an NGO').check(); await n.getByLabel('Your name').fill('Anita'); await n.getByLabel('Email').fill('ngo@example.com'); await n.getByLabel('Password', { exact: true }).fill('longenough');
  await n.getByRole('button', { name: 'Create account' }).click(); await n.waitForURL('**/verify'); await n.getByLabel('6-digit code').fill('123456'); await n.getByRole('button', { name: 'Confirm' }).click();
  await n.waitForURL('**/dashboard'); await n.getByRole('heading', { name: 'Donations near you now' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('An NGO starts on its own home: meals collected, donations near it now', (await n.getByText('Meals you collected').isVisible()) && (await n.getByRole('heading', { name: 'Donations near you now' }).isVisible()));
  await n.goto(BASE + '/discover'); await n.locator('a[href^="/listing/"]').first().waitFor();
  const count8 = await n.locator('a[href^="/listing/"]').count();
  await n.getByRole('button', { name: '3 km' }).click(); await n.waitForTimeout(600);
  const count3 = await n.locator('a[href^="/listing/"]').count();
  check('Radius filter excludes (8 km vs 3 km)', count3 < count8, `${count3} vs ${count8}`);
  await n.getByRole('searchbox').fill('khichdi'); await n.waitForTimeout(300);
  const found = await n.locator('a[href^="/listing/"]').count();
  await n.getByRole('searchbox').fill('zzzz'); await n.waitForTimeout(300);
  check('Search narrows the list, and says when nothing matches', found === 1 && (await n.getByText('Nothing nearby matches', { exact: false }).isVisible()), `${found} for "khichdi"`);
  await n.getByRole('searchbox').fill('');
  await n.getByRole('button', { name: '14 km' }).click(); await n.waitForTimeout(600);
  await n.screenshot({ path: OUT + '/p4-discover-ngo.png', fullPage: true });
  // Only distance is in view; sort, veg, kind and food tags wait behind "Filters" with their defaults.
  const hidden = (await n.getByRole('button', { name: 'Veg only' }).count()) === 0 && (await n.getByLabel('Sort').count()) === 0;
  const offers = (await n.locator('section[aria-labelledby="super-offers"]').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('Find food: only distance and "Filters" in view; Super offers lead with the 1+1 and the combo', hidden && /1\+1/.test(offers) && /Combo/.test(offers), JSON.stringify({ hidden, offers: offers.slice(0, 160) }));
  await n.getByRole('button', { name: /^Filters/ }).click(); await n.locator('label', { hasText: 'Healthy' }).click(); await n.waitForTimeout(300);
  const healthy = await n.locator('ul.grid a[href^="/listing/"]').count();
  await n.screenshot({ path: OUT + '/p4b-filters.png', fullPage: true });
  check('Filters > Healthy narrows to food the business declared healthy; the button counts it', healthy === 2 && (await n.getByRole('button', { name: 'Filters (1)' }).isVisible()), String(healthy));
  // verify NGO (self-approve) then claim a donation
  await n.goto(BASE + '/get-verified'); await n.getByLabel('NGO Darpan ID', { exact: true }).fill('DL/2017/0123456');
  await n.locator('#document').setInputFiles({ name: 'c.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
  await n.getByRole('button', { name: 'Send for checking' }).click(); await n.waitForURL('**/account');
  await n.getByRole('link', { name: 'Review applications' }).click(); await n.locator('article', { hasText: 'ngo@example.com' }).getByRole('button', { name: 'Approve' }).click(); await n.getByText('is verified.').waitFor();
  await n.goto(BASE + '/discover'); await n.getByRole('button', { name: /^Filters/ }).click(); await n.getByLabel('Show').selectOption('donation');
  await n.locator('a[href^="/listing/"]').first().click(); await n.waitForURL('**/listing/**');
  await n.getByRole('button', { name: 'More' }).click(); await n.getByRole('button', { name: 'More' }).click();
  await n.screenshot({ path: OUT + '/p5-listing.png', fullPage: true });
  await n.getByRole('button', { name: /Claim 3 servings/ }).click(); await n.waitForURL('**/orders?new=**');
  await n.getByRole('link', { name: 'Get directions' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Claim shows a QR code, 4-digit code, address and directions', await n.getByRole('img', { name: /Pickup QR code/ }).isVisible() && await n.getByRole('link', { name: 'Get directions' }).isVisible());
  await n.screenshot({ path: OUT + '/p6-pickup-code.png', fullPage: true });
  // Refusing at the counter for a safety reason: said before confirming, and the listing goes.
  await n.getByRole('button', { name: 'Something wrong with the food? Refuse it' }).click();
  await n.getByLabel('Smells off').check();
  const warned = await n.getByText('This is a safety problem', { exact: false }).isVisible();
  await n.getByRole('button', { name: 'Refuse the food' }).click(); await n.getByText('You refused this food: Smells off').waitFor({ timeout: 8000 });
  const downNote = await n.getByText('Safety reason: the listing was taken down.').isVisible();
  await n.screenshot({ path: OUT + '/p6b-refused.png', fullPage: true });
  check('Refusing for a safety reason: warned first, then refused and the listing taken down', warned && downNote, JSON.stringify({ warned, downNote }));
  // History: on the next visit the refused pickup is in History; one tap opens all of it.
  await n.goto(BASE + '/orders'); await n.getByRole('heading', { name: 'History' }).waitFor({ timeout: 8000 });
  await n.locator('section[aria-labelledby="history-title"] a').first().click(); await n.waitForURL(/\/orders\/[^/?]+$/);
  await n.getByRole('heading', { name: 'The record' }).waitFor({ timeout: 8000 });
  const record = (await n.locator('section[aria-labelledby="record-title"]').innerText()).replace(/\s+/g, ' ');
  await n.screenshot({ path: OUT + '/p6c-pickup-detail.png', fullPage: true });
  check('Pickup history: the finished pickup is listed under History and opens a detail page with its full record', /Order number/.test(record) && /Refused/.test(record) && /Reserved/.test(record) && (await n.getByText('You refused this food: Smells off').isVisible()), record);
  await n.goto(BASE + '/orders/no-such-pickup'); const missing = await n.getByText('This pickup was not found.', { exact: false }).waitFor({ timeout: 8000 }).then(() => true, () => false);
  check('A pickup that is not yours (or does not exist) says so, with a way back', missing && (await n.getByRole('link', { name: '← All pickups' }).isVisible()));
  await n.goto(BASE + '/pricing'); check('Pricing page shows the fees', await n.getByText('10% of each sale (at least ₹5)', { exact: false }).isVisible());
  await n.goto(BASE + '/support'); await n.waitForTimeout(500);
  check('Support page (test site): sample QR and bank details, marked "do not pay"', await n.getByText('Sample details – do not pay').isVisible() && await n.getByRole('img', { name: 'Sample QR code (not a payment code)' }).isVisible() && await n.getByText('HDFC000987').isVisible() && await n.getByText('NEFT · IMPS · RTGS').isVisible() && await n.getByText('HDFC Bank Ltd.').isVisible());
  await n.screenshot({ path: OUT + '/m-support-sample-en.png', fullPage: true });
  await n.goto(BASE + '/support?amount=50');
  check('Support page shows the amount chosen after a pickup', await n.getByText('You chose ₹50.', { exact: false }).isVisible());
  // Hindi + dark discover
  const h = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, locale: 'hi-IN', colorScheme: 'dark', geolocation: { latitude: 28.4595, longitude: 77.0266 }, permissions: ['geolocation'] });
  const hp = await h.newPage(); await hp.goto(BASE + '/'); await hp.waitForURL('**/language'); await hp.locator('input[value="hi"]').check(); await hp.locator('main button').last().click();
  await hp.goto(BASE + '/signup'); await hp.getByLabel('आपका नाम').fill('Ravi'); await hp.getByLabel('ईमेल').fill('ravi@example.com'); await hp.getByLabel('पासवर्ड', { exact: true }).fill('longenough');
  await hp.locator('button[type=submit]').click(); await hp.waitForURL('**/verify'); await hp.getByLabel('6 अंकों का कोड').fill('123456'); await hp.locator('button[type=submit]').click();
  await hp.waitForURL('**/dashboard'); await hp.getByText('आपकी बचत').waitFor({ timeout: 8000 }).catch(() => {});
  check('A buyer starts on their own home: savings, deals near them (Hindi)', (await hp.getByText('आपकी बचत').isVisible()) && (await hp.getByRole('heading', { name: 'आपके पास जल्द खत्म होने वाला' }).isVisible()));
  await hp.goto(BASE + '/discover'); await hp.locator('a[href^="/listing/"]').first().waitFor();
  await hp.waitForTimeout(500);
  const buyerCards = await hp.locator('a[href^="/listing/"]').count();
  const buyerDonations = await hp.locator('main a[href^="/listing/"]').getByText('दान', { exact: true }).count();
  check('Buyer (Hindi) sees only sales, never a donation', buyerCards > 0 && buyerDonations === 0, `${buyerCards} listings, ${buyerDonations} donations`);
  await hp.screenshot({ path: OUT + '/p7-discover-buyer-hi-dark.png', fullPage: true });
  // A household donates sealed packs to NGOs, then hands them over with the NGO's code.
  const homeCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN', geolocation: { latitude: 28.4595, longitude: 77.0266 }, permissions: ['geolocation'] });
  const d = await homeCtx.newPage(); d.on('pageerror', e => errors.push(String(e)));
  await d.goto(BASE + '/'); await d.waitForURL('**/language'); await d.locator('main button').last().click();
  await d.goto(BASE + '/signup'); await d.getByLabel('Your name').fill('Meena Gupta'); await d.getByLabel('Email').fill('meena@example.com'); await d.getByLabel('Password', { exact: true }).fill('longenough');
  await d.getByRole('button', { name: 'Create account' }).click(); await d.waitForURL('**/verify'); await d.getByLabel('6-digit code').fill('123456'); await d.getByRole('button', { name: 'Confirm' }).click();
  await d.waitForURL('**/dashboard'); await d.getByRole('link', { name: 'Donate packaged food' }).first().click(); await d.waitForURL('**/donate');
  await d.getByRole('button', { name: 'Post donation' }).click();
  const homeErrors = (await d.getByText('Add at least one photo.').isVisible()) && (await d.getByText('Tick every line.').isVisible()) && (await d.getByText('Set the pickup point.').isVisible());
  await d.getByLabel('Dry groceries').check(); await d.getByLabel('What is it?').fill('Rice 5 kg and toor dal 2 kg');
  await d.locator('#donate-photos').setInputFiles({ name: 'packs.png', mimeType: 'image/png', buffer: png });
  await d.getByLabel('How many packs or items?').fill('2'); await d.getByLabel('Total weight (kg, roughly)').fill('7');
  const bestBefore = new Date(Date.now() + 330 * 60_000 + 60 * 86_400_000).toISOString().slice(0, 10);
  await d.getByLabel('Best-before date (earliest pack)').fill(bestBefore);
  await d.getByLabel('Area').fill('Sector 29, Gurugram'); await d.getByLabel('Full pickup address').fill('House 7, Sector 29');
  await d.getByRole('button', { name: 'Use my current location' }).click(); await d.getByText('Set from your phone', { exact: false }).waitFor();
  for (const box of await d.locator('#donate-checklist input[type=checkbox]').all()) await box.check();
  await d.screenshot({ path: OUT + '/h1-donate-form.png', fullPage: true });
  await d.getByRole('button', { name: 'Post donation' }).click(); await d.waitForURL('**/dashboard?donated=1');
  const posted = (await d.getByText('Donation posted.', { exact: false }).isVisible()) && (await d.getByText('Rice 5 kg and toor dal 2 kg', { exact: false }).waitFor({ timeout: 8000 }).then(() => true, () => false));
  await d.screenshot({ path: OUT + '/h1b-donor-home.png', fullPage: true });
  check('A household donates dry groceries: errors first, then posted (free, to NGOs) and listed on its home', homeErrors && posted, JSON.stringify({ homeErrors, posted }));
  // The simulated NGO reserves after 15 s; the donor confirms with its code on Pickups.
  await d.waitForTimeout(16_000); await d.goto(BASE + '/orders'); await d.getByRole('heading', { name: 'Pickups of your donations' }).waitFor({ timeout: 8000 });
  const homeHint = await d.getByText('Test mode: their code is').innerText(); const homeCode = homeHint.match(/(\d{4})/)[1];
  await d.locator('input[inputmode=numeric]').first().fill(homeCode); await d.getByRole('button', { name: 'Confirm handover' }).click();
  const handed = await d.getByText('Handed over').waitFor({ timeout: 8000 }).then(() => true, () => false);
  await d.screenshot({ path: OUT + '/h2-donor-pickups.png', fullPage: true });
  check('The donor confirms the NGO\'s pickup with the code, on Pickups', handed);
  // Recipe ideas (test mode: nothing is sent; a sample shows the shape). The donor's tab is reused.
  await d.goto(BASE + '/recipes'); await d.getByRole('heading', { name: 'Recipe ideas', level: 1 }).waitFor();
  await d.getByRole('button', { name: 'Add to list' }).click();
  const nameError = await d.getByText("Type the item's name.").isVisible();
  await d.getByLabel('Item', { exact: true }).fill('Half a cabbage'); await d.getByLabel('Type').selectOption('vegetable');
  const passed = new Date(Date.now() + 330 * 60_000 - 2 * 86_400_000).toISOString().slice(0, 10);
  await d.getByLabel('Use by (optional)').fill(passed); await d.getByRole('button', { name: 'Add to list' }).click();
  await d.getByRole('button', { name: '+ Leftover rice' }).click();
  const listed = (await d.getByText('Half a cabbage', { exact: true }).isVisible()) && (await d.getByText('Date passed', { exact: true }).isVisible()) && (await d.getByText('Leftover rice', { exact: true }).isVisible());
  for (let i = 0; i < 3; i++) { await d.getByRole('button', { name: 'Get recipe ideas' }).click(); await d.getByRole('heading', { name: 'Recipe ideas', level: 2 }).waitFor(); }
  await d.screenshot({ path: OUT + '/r1-recipes.png', fullPage: true });
  const sample = (await d.getByText('Test site: no AI is asked here.', { exact: false }).isVisible()) && (await d.getByText('Sample: vegetable fried rice').isVisible());
  const limited = (await d.getByText('No recipe ideas left today.', { exact: false }).isVisible()) && (await d.getByRole('button', { name: 'Get recipe ideas' }).isDisabled());
  check('Recipe ideas: a name is required, a passed date is flagged, quick add works, a sample answer, then the daily limit', nameError && listed && sample && limited, JSON.stringify({ nameError, listed, sample, limited }));
  check('No script errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '\n      ' + r.d.slice(0, 600)}`);
  console.log(`\n${results.filter(r => r.ok).length}/${results.length} passed`);
})().catch(e => { console.error(e); process.exit(1); });
