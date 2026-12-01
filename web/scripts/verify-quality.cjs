/**
 * Quality audit of EVERY screen, in test mode: each role (visitor, business,
 * NGO, buyer), on a phone and a laptop, in English light and Hindi dark.
 *
 *   cd web && VITE_DEMO_MODE=true npm run build && npm run preview
 *   node scripts/verify-quality.cjs [screenshot-dir]
 *   ALL_THEMES=1 node scripts/verify-quality.cjs      # also the colour themes
 *
 * Flags, per screen:
 *   - text spilling out of its box (a label wider than its card, say)
 *   - text below WCAG contrast (4.5:1, or 3:1 for large text), measured
 *     against the real background colours, whatever theme is on
 *   - sideways scrolling
 *   - tap targets under 44 px (links inside a sentence excepted)
 *   - broken images, untranslated keys ("dashboard.title"), console errors
 * Then LOOK at the screenshots: a machine cannot tell you it looks right.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(process.cwd(), 'verify-output', 'quality');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.VERIFY_URL || 'http://localhost:8900').replace(/\/$/, '');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null; // e.g. ONLY=business,ngo

const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
};
const STYLES = [
  { name: 'en-light', language: 'en', palette: 'saffron', mode: 'light' },
  { name: 'hi-dark', language: 'hi', palette: 'saffron', mode: 'dark' },
  // ALL_THEMES=1 also checks the other palettes, light and dark, in English.
  ...(process.env.ALL_THEMES
    ? ['royal', 'teal', 'graphite'].flatMap((palette) => ['light', 'dark'].map((mode) => ({ name: `en-${palette}-${mode}`, language: 'en', palette, mode })))
    : []),
];
const PDF = { name: 'doc.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') };
// A small, valid JPEG-like PNG is enough: the app only needs a decodable image.
const PHOTO = {
  name: 'food.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
};

/** Runs inside the page. Returns a list of problems on the current screen. */
function auditScreen() {
  const problems = [];
  const describe = (el) => {
    const text = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return `<${el.tagName.toLowerCase()}> "${text}"`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    }
    return true;
  };

  // Colours: let a canvas turn any CSS colour (oklab, color-mix…) into sRGB.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = (css) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top, below) => [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat(1);
  const luminance = ([r, g, b]) => {
    const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  /** The colour actually behind an element, or null when a photo is behind it. */
  const background = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = rgba(cs.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let colour = rgba(getComputedStyle(document.body).backgroundColor);
    for (let i = layers.length - 1; i >= 0; i -= 1) colour = over(layers[i], colour);
    return colour;
  };
  const disabledInside = (el) => !!el.closest('button:disabled, fieldset:disabled, [aria-disabled="true"]') || !!el.closest('label')?.querySelector('input:disabled');

  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) problems.push(`page scrolls sideways by ${doc.scrollWidth - doc.clientWidth}px`);

  const all = [...document.querySelectorAll('header *, main *, nav *, aside *')];
  for (const el of all) {
    if (!visible(el)) continue;
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const cs = getComputedStyle(el);

    // Untranslated keys show up as dotted names.
    if (ownText && /^[a-z][a-zA-Z]*(\.[a-zA-Z0-9_]+)+$/.test(el.textContent.trim())) problems.push(`untranslated: ${describe(el)}`);

    // Contrast of its own text against what is really behind it.
    if (ownText && !disabledInside(el) && !el.closest('[aria-hidden="true"]')) {
      const bg = background(el);
      if (bg) {
        const fg = over(rgba(cs.color), bg);
        const size = parseFloat(cs.fontSize);
        const bold = Number(cs.fontWeight) >= 700;
        const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
        const r = ratio(fg, bg);
        if (r < need) problems.push(`contrast ${r.toFixed(2)}:1 (needs ${need}): ${describe(el)}`);
      }
    }

    // Content wider than the box it sits in (scroll strips and truncation are fine).
    const boxed = cs.borderTopWidth !== '0px' || rgba(cs.backgroundColor)[3] > 0 || /^(LABEL|BUTTON|A)$/.test(el.tagName);
    if (boxed && cs.overflowX === 'visible' && cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      problems.push(`content spills ${el.scrollWidth - el.clientWidth}px out of ${describe(el)}`);
    }

    // Tap targets: 44 px, except a link inside a sentence.
    const tappable = el.matches('a[href], button, label:has(input[type=radio]), label:has(input[type=checkbox])');
    if (tappable && !disabledInside(el)) {
      const inSentence = el.tagName === 'A' && el.parentElement && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const r = el.getBoundingClientRect();
      if (!inSentence && (r.height < 43.5 || r.width < 43.5)) problems.push(`small tap target ${Math.round(r.width)}x${Math.round(r.height)}: ${describe(el)}`);
    }

    if (el.tagName === 'IMG' && el.complete && el.naturalWidth === 0) problems.push(`broken image: ${el.getAttribute('src')?.slice(0, 60)}`);
  }
  return problems;
}

(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  // Full Chromium (new headless): the default headless shell reports
  // notifications as blocked, which would hide the Food alerts settings.
  const browser = await chromium.launch({ channel: 'chromium', ...(proxy ? { proxy } : {}) });
  const report = [];

  async function openAs(role, device) {
    const ctx = await browser.newContext({
      ...DEVICES[device],
      deviceScaleFactor: 1,
      locale: 'en-IN',
      geolocation: { latitude: 28.4595, longitude: 77.0266 },
      permissions: ['geolocation', 'notifications'],
    });
    const page = await ctx.newPage();
    page.consoleErrors = [];
    page.on('console', (m) => m.type() === 'error' && page.consoleErrors.push(m.text().slice(0, 160)));
    page.on('pageerror', (e) => page.consoleErrors.push(String(e).slice(0, 160)));
    await page.goto(BASE + '/');
    await page.waitForURL('**/language');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL(BASE + '/');
    const extra = {};
    if (role === 'visitor') return { ctx, page, extra };

    const label = { business: 'Share food as a business', ngo: 'Collect food for an NGO', buyer: null }[role];
    await page.goto(BASE + '/signup');
    if (label) await page.getByLabel(label).check();
    await page.getByLabel('Your name').fill('Asha Rao');
    if (role === 'business') await page.getByLabel('Business name').fill('Asha Tiffin Centre');
    await page.getByLabel('Email').fill(`${role}@example.com`);
    await page.getByLabel('Password', { exact: true }).fill('longenough');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL('**/verify');
    await page.getByLabel('6-digit code').fill('123456');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await page.waitForURL((u) => !u.pathname.endsWith('/verify'));

    if (role === 'business' || role === 'ngo') {
      await page.goto(BASE + '/get-verified');
      if (role === 'business') await page.getByLabel('FSSAI licence number (14 digits)').fill('12345678901234');
      else await page.getByLabel('NGO Darpan ID', { exact: true }).fill('DL/2017/0123456');
      await page.locator('#document').setInputFiles(PDF);
      await page.getByRole('button', { name: 'Send for checking' }).click();
      await page.waitForURL('**/account');
      await page.goto(BASE + '/admin');
      await page.locator('article', { hasText: `${role}@example.com` }).getByRole('button', { name: 'Approve' }).click();
      await page.getByText('is verified.').waitFor();
    }
    if (role === 'business') {
      await page.goto(BASE + '/post');
      await page.getByLabel('Sale').check();
      await page.getByLabel('What food is it?').fill('Veg thali boxes');
      await page.locator('#post-photos').setInputFiles(PHOTO);
      await page.getByLabel('How many servings?').fill('12');
      await page.getByLabel('Original price per serving (₹)').fill('150');
      await page.getByLabel('Your price per serving (₹)').fill('70');
      await page.getByLabel('Area').fill('Sector 29, Gurugram');
      await page.getByLabel('Full pickup address').fill('Shop 12, Sector 29 market');
      await page.getByRole('button', { name: 'Use my current location' }).click(); await page.getByText('Set from your phone', { exact: false }).waitFor();
      for (const box of await page.locator('fieldset', { hasText: 'Food safety checklist' }).locator('input[type=checkbox]').all()) await box.check();
      await page.getByRole('button', { name: 'Post food' }).last().click();
      await page.waitForURL('**/dashboard?posted=1');
      await page.waitForTimeout(16_000); // the test NGO reserves it
    }
    if (role === 'ngo' || role === 'buyer') {
      await page.goto(BASE + '/discover');
      await page.locator('a[href^="/listing/"]').first().waitFor();
      extra.listing = await page.locator('a[href^="/listing/"]').first().getAttribute('href');
      await page.goto(BASE + extra.listing);
      await page.getByRole('button', { name: /^(Claim|Reserve|Buy)/ }).first().click();
      await page.waitForURL('**/orders?new=**');
    }
    return { ctx, page, extra };
  }

  // The profile again, with Food alerts on (test mode keeps that on the device).
  const ALERTS_ON = '/account?alerts=on';
  const PAGES = {
    visitor: ['/', '/language', '/signup', '/login', '/forgot', '/account', '/support', '/pricing', '/no-such-page'],
    business: ['/dashboard', '/post', '/orders', '/account', '/get-verified', '/admin', '/', '/business/profile'],
    ngo: (x) => ['/dashboard', '/discover', x.listing, '/orders', '/account', ALERTS_ON],
    buyer: (x) => ['/dashboard', '/discover', x.listing, '/orders', '/account', ALERTS_ON, '/discover?tab=places', '/b/test-owner-2', '/donate', '/recipes'],
  };

  for (const role of Object.keys(PAGES)) {
    if (ONLY && !ONLY.includes(role)) continue;
    for (const device of Object.keys(DEVICES)) {
      let session;
      try {
        session = await openAs(role, device);
      } catch (e) {
        report.push({ where: `${role}/${device} setup`, problems: [`could not set up: ${String(e).split('\n').slice(0, 4).join(' | ')}`] });
        continue;
      }
      const { ctx, page, extra } = session;
      const pages = typeof PAGES[role] === 'function' ? PAGES[role](extra) : PAGES[role];
      for (const style of STYLES) {
        await page.evaluate(({ language, palette, mode }) => {
          localStorage.setItem('annapurna.language', language);
          localStorage.setItem('annapurna.palette', palette);
          localStorage.setItem('annapurna.mode', mode);
        }, style);
        for (const url of pages) {
          const where = `${role}/${device}/${style.name} ${url}`;
          page.consoleErrors.length = 0;
          try {
            await page.evaluate(
              ({ on, ngo }) => localStorage.setItem('annapurna.demoAlerts', on ? JSON.stringify({ radiusKm: 8, donations: ngo, sales: true, vegOnly: false }) : 'null'),
              { on: url === ALERTS_ON, ngo: role === 'ngo' }
            );
            await page.goto(BASE + url);
            await page.waitForLoadState('networkidle');
            // Bring lazy photos in, then back to the top.
            for (let y = 0; y < 6000; y += 500) await page.evaluate((to) => window.scrollTo(0, to), y);
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.waitForTimeout(400);
            const problems = await page.evaluate(auditScreen);
            problems.push(...page.consoleErrors.map((e) => `console: ${e}`));
            report.push({ where, problems });
            const file = `${role}-${device}-${style.name}-${url.replace(/[^a-z0-9]+/gi, '_') || 'home'}.png`;
            await page.screenshot({ path: path.join(OUT, file), fullPage: true });
          } catch (e) {
            report.push({ where, problems: [`failed to open: ${String(e).split('\n')[0]}`] });
          }
        }
      }
      await ctx.close();
    }
  }
  await browser.close();

  let total = 0;
  for (const { where, problems } of report) {
    const unique = [...new Set(problems)];
    total += unique.length;
    console.log(`${unique.length ? 'FAIL' : 'PASS'}  ${where}`);
    for (const p of unique) console.log(`      ${p}`);
  }
  console.log(`\n${report.length} screens, ${total} problems`);
  if (total) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
