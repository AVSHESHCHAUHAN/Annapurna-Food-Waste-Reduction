/**
 * Phone checks against the PRODUCTION build — run after every web step.
 *
 *   cd web && npm run build && npm run preview      # serves :8900
 *   node scripts/verify-phone.cjs [screenshot-dir]  # in a second terminal
 *   VERIFY_URL=https://… node scripts/verify-phone.cjs   # a deployed site
 *
 * Needs Playwright with Chromium (preinstalled in the Claude cloud sandbox;
 * elsewhere: npm i -g playwright && npx playwright install chromium).
 * Screenshots land in ./verify-output (git-ignored) unless a dir is given.
 * Then LOOK at them: light and dark, English and Hindi.
 */
const { chromium } = require('playwright');
const OUT = process.argv[2] || require('path').join(process.cwd(), 'verify-output');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = (process.env.VERIFY_URL || 'http://localhost:8900').replace(/\/$/, '');
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });

(async () => {
  // Behind an HTTPS proxy (e.g. the Claude cloud sandbox), Chromium must be
  // told to use it; local addresses bypass it.
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const browser = await chromium.launch(proxy ? { proxy } : {});
  // Settings switches are labels around visually hidden radios: tap the label, as a finger would.
  const tapChoice = (page, name) => page.locator('label').filter({ has: page.getByRole('radio', { name, exact: true }) }).click();
  const phone = (o = {}) => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: o.locale || 'en-IN', colorScheme: o.colorScheme || 'light' });
  // The test's own "is the network really off?" probe is the only error allowed.
  const watch = (page, errors) => { page.on('console', m => { if (m.type() === 'error' && !(m.location().url || '').includes('/not-cached-')) errors.push(`${m.text()} @ ${m.location().url}`); }); page.on('pageerror', e => errors.push(String(e))); };

  // 1 — first visit on an English phone, light mode; choose Hindi
  let errors = [];
  let ctx = await phone(); let page = await ctx.newPage(); watch(page, errors);
  await page.goto(BASE + '/');
  await page.waitForURL('**/language');
  check('First visit opens the language screen', page.url().endsWith('/language'), page.url());
  const h1 = await page.locator('h1').innerText(); const sub = await page.locator('h1 + p').innerText();
  check('Question shown in English AND Hindi', h1 === 'Choose your language' && sub === 'अपनी भाषा चुनें', `${h1} / ${sub}`);
  await page.screenshot({ path: OUT + '/app-1-language-en-light.png' });
  await page.locator('input[value="hi"]').check();
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  check('Tapping हिन्दी switches the screen at once', (await page.locator('h1').innerText()) === 'अपनी भाषा चुनें');
  await page.screenshot({ path: OUT + '/app-2-language-hi-light.png' });
  await page.getByRole('button', { name: 'आगे बढ़ें' }).click();
  await page.waitForURL(BASE + '/');
  await page.locator('h1', { hasText: 'बचा हुआ खाना' }).waitFor({ timeout: 5000 }).catch(() => {});
  const heroHi = await page.locator('h1').innerText();
  check('Home page in Hindi after Continue', heroHi.includes('बचा हुआ खाना'), heroHi);
  await page.screenshot({ path: OUT + '/app-3-home-hi-light.png', fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('No sideways scrolling at 390 px', overflow <= 0, `overflow ${overflow}px`);
  const targets = await page.$$eval('header a, header button, main a, main button', els => els.map(e => { const r = e.getBoundingClientRect(); return { t: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 18), w: Math.round(r.width), h: Math.round(r.height) }; }));
  const small = targets.filter(s => s.h < 44 || s.w < 44);
  check('Every tap target is at least 44 px', small.length === 0, JSON.stringify(small.length ? small : targets));
  // Language and light/dark live on the profile page, not in the header.
  check('Header (signed out): logo, Log in and the profile button only', (await page.locator('header button').count()) === 0 && (await page.locator('header a').count()) === 3 && (await page.locator('header a[href="/login"]').isVisible()));
  await page.locator('header a[href="/account"]').click(); await page.waitForURL('**/account');
  await tapChoice(page, 'डार्क');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'saffron-dark');
  const meta = await page.$eval('meta[name=theme-color]', m => m.content);
  check('Profile settings: dark mode, and the status bar colour follows', meta.toLowerCase() === '#100c09', meta);
  await page.screenshot({ path: OUT + '/app-4a-settings-hi-dark.png', fullPage: true });
  await page.locator('header a').first().click(); await page.waitForURL(BASE + '/');
  await page.screenshot({ path: OUT + '/app-4-home-hi-dark.png', fullPage: true });
  await page.reload();
  const kept = await page.evaluate(() => ({ lang: document.documentElement.lang, theme: document.documentElement.dataset.theme, path: location.pathname }));
  check('Hindi + dark mode remembered after reload', kept.lang === 'hi' && kept.theme === 'saffron-dark' && kept.path === '/', JSON.stringify(kept));

  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });

  // Installability in a separate context: an attached DevTools session stops
  // Playwright's offline switch from reaching the page (found while testing).
  {
    const ictx = await phone(); const ipage = await ictx.newPage();
    await ipage.goto(BASE + '/'); await ipage.evaluate(async () => { await navigator.serviceWorker.ready; });
    await ipage.reload(); await ipage.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    const cdp = await ictx.newCDPSession(ipage);
    const inst = await cdp.send('Page.getInstallabilityErrors');
    check('Installable: Chrome reports no installability errors', inst.installabilityErrors.length === 0, JSON.stringify(inst.installabilityErrors));
    const man = await cdp.send('Page.getAppManifest');
    check('Manifest parses without errors', (man.errors || []).length === 0, JSON.stringify(man.errors));
    await ictx.close();
  }

  await ctx.setOffline(true);
  await page.reload();
  const net = await page.evaluate(() => fetch('/not-cached-' + Date.now()).then(() => 'reached the network', () => 'no network'));
  check('Network really is cut for the offline checks', net === 'no network' && (await page.evaluate(() => navigator.onLine)) === false, net);
  const offH1 = await page.locator('h1').innerText();
  check('Opens with NO network (offline)', offH1.includes('बचा हुआ खाना'), offH1);
  const banner = await page.locator('[role=status]').first().innerText({ timeout: 5000 }).catch(() => '');
  check('Offline banner shown, in Hindi', banner.includes('ऑफ़लाइन'), banner);
  await page.screenshot({ path: OUT + '/app-5-offline-hi-dark.png' });
  await page.goto(BASE + '/language');
  check('A deep link also opens offline', (await page.locator('h1').innerText()) === 'अपनी भाषा चुनें');
  await ctx.setOffline(false);
  await page.goto(BASE + '/does-not-exist');
  check('Unknown address shows the not-found page', (await page.locator('h1').innerText()) === 'पेज नहीं मिला');
  check('No console errors during all of the above', errors.length === 0, errors.join(' | '));
  await ctx.close();

  // 2 — phone in dark mode, English
  ctx = await phone({ colorScheme: 'dark' }); page = await ctx.newPage();
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  check('First visit follows the phone\'s dark mode', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'saffron-dark');
  await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(BASE + '/');
  await page.screenshot({ path: OUT + '/app-6-home-en-dark.png', fullPage: true });
  await page.locator('header a[href="/account"]').click(); await page.waitForURL('**/account');
  await tapChoice(page, 'हिन्दी');
  await page.waitForFunction(() => document.documentElement.lang === 'hi');
  const inHindi = await page.locator('h1').innerText();
  await tapChoice(page, 'English');
  await tapChoice(page, 'Light');
  await page.waitForFunction(() => document.documentElement.lang === 'en' && document.documentElement.dataset.theme === 'saffron-light');
  check('Profile settings: language and light mode change at once', inHindi === 'स्वागत है' && (await page.locator('h1').innerText()) === 'Welcome', inHindi);
  await page.screenshot({ path: OUT + '/app-6b-settings-en-light.png', fullPage: true });
  await page.locator('header a').first().click(); await page.waitForURL(BASE + '/');
  await page.screenshot({ path: OUT + '/app-7-home-en-light.png', fullPage: true });
  await ctx.close();

  // 2b — home photos load; the film loads nothing from YouTube until play is tapped
  ctx = await phone(); page = await ctx.newPage();
  const elsewhere = [];
  // Our own API (the live impact figures) is not "another site": only third parties count.
  const API_HOST = 'api.annapurna.my.id';
  page.on('request', r => { const host = new URL(r.url()).hostname; if (host !== new URL(BASE).hostname && host !== API_HOST && host !== 'localhost') elsewhere.push(r.url()); });
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(BASE + '/');
  const play = page.getByRole('button', { name: /Play FSSAI/ });
  await play.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('main img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 10000 }).catch(() => {});
  const photos = await page.$$eval('main img', els => els.map(i => ({ file: i.currentSrc.split('/').pop(), width: i.naturalWidth })));
  // The footer's logo is an image too: look for the two photos by name.
  const named = (name) => photos.find(p => p.file.startsWith(name));
  check('Home photos load: the thali and the film cover', named('thali')?.width > 0 && named('food-bin')?.width > 0 && photos.every(p => p.width > 0), JSON.stringify(photos));
  check('Nothing loads from YouTube (or any other site) before play is tapped', elsewhere.length === 0 && (await page.locator('iframe').count()) === 0, elsewhere.join(' '));
  await page.waitForTimeout(500); // decoding is async: let the photo paint
  await page.screenshot({ path: OUT + '/app-7b-film-en-light.png' });
  await play.click();
  const film = (await page.locator('iframe').getAttribute('src')) || '';
  check('Tapping play opens FSSAI\'s film in YouTube\'s privacy-enhanced player', film.startsWith('https://www.youtube-nocookie.com/embed/660RdeA9xCQ'), film);
  await ctx.close();

  // 2c — until real details exist, the live site shows the draft ones, always marked as samples (decided 2026-12-02)
  ctx = await phone(); page = await ctx.newPage();
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(BASE + '/');
  await page.goto(BASE + '/support'); await page.getByRole('heading', { name: 'Support Annapurna' }).waitFor();
  await page.waitForTimeout(500);
  check('Live site support page: the draft details, under "Sample details – do not pay"', (await page.getByText('Sample details – do not pay').isVisible()) && (await page.getByText('HDFC000987').isVisible()));
  await ctx.close();

  // 3 — Hindi phone
  ctx = await phone({ locale: 'hi-IN' }); page = await ctx.newPage();
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  check('Hindi phone: Hindi is pre-selected and shown first', (await page.locator('input[value="hi"]').isChecked()) && (await page.locator('h1').innerText()) === 'अपनी भाषा चुनें');
  await ctx.close();

  // 4 — browser storage blocked (private mode, some in-app browsers)
  ctx = await phone();
  await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } }); });
  page = await ctx.newPage(); errors = []; watch(page, errors);
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(BASE + '/');
  await page.locator('header a').first().click(); await page.waitForTimeout(300);
  check('Storage blocked: Continue works, no loop back to the language screen', new URL(page.url()).pathname === '/', page.url());
  check('Storage blocked: no errors', errors.length === 0, errors.join(' | '));
  await ctx.close();

  // 5 — laptop
  ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-IN' }); page = await ctx.newPage();
  await page.goto(BASE + '/'); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(BASE + '/');
  await page.waitForFunction(() => [...document.querySelectorAll('main img')].slice(0, 1).every(i => i.complete && i.naturalWidth > 0), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/app-8-laptop-en-light.png' });
  await ctx.close();

  // 6 — slow phone: slow 4G + CPU 4x slower, first visit and repeat visit
  ctx = await phone(); page = await ctx.newPage();
  const c = await ctx.newCDPSession(page);
  await c.send('Network.enable');
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let enc = '';
  page.on('response', r => { if (r.url().includes('/assets/index-') && r.url().endsWith('.js')) enc = r.headers()['content-encoding'] || 'none'; });
  let t0 = Date.now(); await page.goto(BASE + '/'); await page.locator('h1').waitFor(); const first = Date.now() - t0;
  const fcp1 = await page.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || -1));
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  t0 = Date.now(); await page.reload(); await page.locator('h1').waitFor(); const repeat = Date.now() - t0;
  const fcp2 = await page.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || -1));
  check(`Slow phone, first visit: first paint ${fcp1} ms, usable ${first} ms (JS sent with compression: ${enc})`, true);
  check(`Slow phone, repeat visit: first paint ${fcp2} ms, usable ${repeat} ms`, true);
  await ctx.close();

  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '\n      ' + r.detail}`);
  const passed = results.filter(r => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
