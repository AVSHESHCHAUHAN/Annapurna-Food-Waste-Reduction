/**
 * Verification checks (step 1.5) against a REAL local server: a business
 * applies with a PDF, the ADMIN_EMAILS account rejects with a reason, the
 * business fixes and resends, the admin approves; Hindi NGO form. 15 checks.
 *
 *   cd server && EMAIL_PROVIDER=log DOCUMENTS_PROVIDER=memory ADMIN_EMAILS=boss@example.com \
 *     npm run dev > /tmp/annapurna-server.log 2>&1
 *   cd web && VITE_API_URL=http://localhost:4000 npm run build && npm run preview
 *   SERVER_LOG=/tmp/annapurna-server.log node scripts/verify-verification.cjs [screenshot-dir]
 *
 * Restart the server between runs (sign-in limits, and boss@ must be new).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2] || path.join(process.cwd(), 'verify-output');
fs.mkdirSync(OUT, { recursive: true });
const LOG = process.env.SERVER_LOG || '/tmp/annapurna-server.log';
const BASE = (process.env.VERIFY_URL || 'http://localhost:8900').replace(/\/$/, '');
// A tiny PDF made on the spot, so the script needs no fixture file.
const PDF = path.join(OUT, 'test-licence.pdf');
fs.writeFileSync(PDF, '%PDF-1.7\n% test FSSAI licence\n');
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
const lastCode = (email) => { const parts = fs.readFileSync(LOG, 'utf8').split(`[email to ${email}]`); const m = parts[parts.length - 1].match(/\b(\d{6})\b/); return parts.length > 1 && m ? m[1] : null; };
async function signUp(page, { type, name, business, email }) {
  await page.goto(BASE + '/signup');
  if (type) await page.getByLabel(type).check();
  await page.getByLabel('Your name').fill(name);
  if (business) await page.getByLabel('Business name').fill(business);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('longenough1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/verify'); await page.waitForTimeout(300);
  await page.getByLabel('6-digit code').fill(lastCode(email));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await toAccount(page);
}
// Signing up lands on the role's home; the account is on the profile page.
async function toAccount(page) {
  await page.waitForURL((u) => !u.pathname.endsWith('/verify'));
  await page.locator('header a[href="/account"]').click(); await page.waitForURL('**/account');
  await page.locator('h1').filter({ hasText: /^(Your account|आपका खाता)$/ }).waitFor();
}
async function phone(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: o.locale || 'en-IN', colorScheme: o.colorScheme || 'light' });
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  if (o.hindi) { await page.locator('input[value="hi"]').check(); await page.waitForFunction(() => document.documentElement.lang === 'hi'); }
  await page.locator('main button').last().click();
  return page;
}
(async () => {
  const browser = await chromium.launch();
  const biz = await phone(browser); const stamp = Date.now();
  await signUp(biz, { type: 'Share food as a business', name: 'Meena Sharma', business: 'Sharma Dhaba', email: `biz${stamp}@example.com` });
  check('Business account shows "Not verified yet" and Get verified', await biz.getByText('Not verified yet', { exact: false }).isVisible() && await biz.getByRole('link', { name: 'Get verified' }).isVisible());
  await biz.getByRole('link', { name: 'Get verified' }).click(); await biz.waitForURL('**/get-verified');
  await biz.getByRole('button', { name: 'Send for checking' }).click();
  check('Empty form: FSSAI and document errors', await biz.getByText('An FSSAI licence number has 14 digits.').isVisible() && await biz.getByText('Choose a photo or PDF of the document.').isVisible());
  await biz.screenshot({ path: OUT + '/v-1-form-errors-en.png', fullPage: true });
  await biz.getByLabel('FSSAI licence number (14 digits)').fill('1234 5678 9012 34');
  await biz.locator('#document').setInputFiles(PDF);
  await biz.getByRole('button', { name: 'Send for checking' }).click();
  await biz.waitForURL('**/account');
  // The address changes before the account screen is drawn: wait for it.
  await biz.getByText('Your documents are being checked.').waitFor({ timeout: 8000 }).catch(() => {});
  check('After sending: "being checked"', await biz.getByText('Your documents are being checked.').isVisible());
  check('Business is not admin (no review link)', !(await biz.getByRole('link', { name: 'Review applications' }).count()));
  // Admin
  const admin = await phone(browser);
  await signUp(admin, { name: 'Boss', email: 'boss@example.com' });
  check('ADMIN_EMAILS account sees Review applications after proving email', await admin.getByRole('link', { name: 'Review applications' }).isVisible());
  await admin.getByRole('link', { name: 'Review applications' }).click(); await admin.waitForURL('**/admin');
  await admin.getByRole('heading', { name: 'Sharma Dhaba' }).waitFor();
  check('Queue shows the application with the cleaned FSSAI number', await admin.getByText('12345678901234').isVisible());
  const [download] = await Promise.all([admin.waitForEvent('download'), admin.getByRole('button', { name: 'Download document' }).click()]);
  const saved = await download.path(); const content = fs.readFileSync(saved, 'utf8');
  check('Admin downloads the exact file', content.includes('test FSSAI licence'), download.suggestedFilename());
  await admin.screenshot({ path: OUT + '/v-2-admin-queue-en.png', fullPage: true });
  await admin.getByRole('button', { name: 'Reject' }).click();
  await admin.getByRole('button', { name: 'Send rejection' }).click();
  check('Reject needs a reason', await admin.getByText('Write a reason of at least 5 characters', { exact: false }).isVisible());
  await admin.getByLabel('Why? They will see this.').fill('The licence photo is blurred.');
  await admin.getByRole('button', { name: 'Send rejection' }).click();
  await admin.getByText('Sharma Dhaba was rejected.').waitFor();
  check('Rejected: gone from the queue', await admin.getByText('Nothing to check right now.').isVisible());
  check('Rejection email sent with the reason', /The licence photo is blurred\./.test(fs.readFileSync(LOG, 'utf8').split(`[email to biz${stamp}@example.com]`).pop()));
  await biz.reload(); await biz.getByText('Reason: The licence photo is blurred.').waitFor({ timeout: 8000 }).catch(() => {});
  check('Business sees the reason and can send again', await biz.getByText('Reason: The licence photo is blurred.').isVisible() && await biz.getByRole('link', { name: 'Get verified' }).isVisible());
  await biz.getByRole('link', { name: 'Get verified' }).click(); await biz.waitForURL('**/get-verified');
  await biz.getByLabel('FSSAI licence number (14 digits)').fill('12345678901234');
  await biz.locator('#document').setInputFiles(PDF);
  await biz.getByRole('button', { name: 'Send for checking' }).click(); await biz.waitForURL('**/account');
  await admin.reload(); await admin.getByRole('heading', { name: 'Sharma Dhaba' }).waitFor();
  await admin.getByRole('button', { name: 'Approve' }).click();
  await admin.getByText('Sharma Dhaba is verified.').waitFor();
  await biz.reload(); await biz.getByText('Verified.').waitFor({ timeout: 8000 }).catch(() => {});
  check('After approval the business shows Verified, no Get verified button', await biz.getByText('Verified.', { exact: true }).isVisible() && !(await biz.getByRole('link', { name: 'Get verified' }).count()));
  await biz.screenshot({ path: OUT + '/v-3-business-verified-en.png', fullPage: true });
  await biz.goto(BASE + '/admin');
  check('A non-admin opening /admin sees "Only admins"', await biz.getByText('Only admins can see this page.').isVisible());
  check('No script errors', !biz.errors.length && !admin.errors.length, [...biz.errors, ...admin.errors].join(' | '));
  // NGO without a Darpan ID: a trust applies with its registration number
  const trust = await phone(browser);
  await signUp(trust, { type: 'Collect food for an NGO', name: 'Anita Verma', email: `trust${stamp}@example.com` });
  await trust.getByRole('link', { name: 'Get verified' }).click(); await trust.waitForURL('**/get-verified');
  await trust.getByLabel('Trust (no Darpan ID)').check();
  check('No Darpan ID: the 2-free-donations note is shown', await trust.getByText('the first 2 donations you receive are free', { exact: false }).isVisible());
  await trust.getByLabel('Registration number (as on the certificate)').fill('iv-123 / 2015');
  await trust.locator('#document').setInputFiles(PDF);
  await trust.screenshot({ path: OUT + '/v-5-trust-form-en.png', fullPage: true });
  await trust.getByRole('button', { name: 'Send for checking' }).click(); await trust.waitForURL('**/account');
  await admin.reload(); await admin.getByText('IV-123 / 2015').waitFor({ timeout: 8000 }).catch(() => {});
  check('Admin sees the trust number, its kind, and the no-Darpan warning', await admin.getByText('IV-123 / 2015').isVisible() && await admin.getByText('Trust registration no.').isVisible() && await admin.getByText('No NGO Darpan ID:', { exact: false }).isVisible());
  // Hindi dark: NGO form
  const ngo = await phone(browser, { locale: 'hi-IN', colorScheme: 'dark', hindi: true });
  await ngo.goto(BASE + '/signup'); await ngo.getByLabel('NGO के लिए खाना लें').check();
  await ngo.getByLabel('आपका नाम').fill('Anita'); await ngo.getByLabel('ईमेल').fill(`ngo${stamp}@example.com`); await ngo.getByLabel('पासवर्ड', { exact: true }).fill('longenough1');
  await ngo.locator('button[type=submit]').click(); await ngo.waitForURL('**/verify'); await ngo.waitForTimeout(300);
  await ngo.getByLabel('6 अंकों का कोड').fill(lastCode(`ngo${stamp}@example.com`)); await ngo.locator('button[type=submit]').click(); await toAccount(ngo);
  await ngo.getByRole('link', { name: 'सत्यापन करवाएँ' }).click(); await ngo.waitForURL('**/get-verified');
  await ngo.getByLabel('NGO दर्पण ID', { exact: true }).fill('12345'); await ngo.locator('button[type=submit]').click();
  check('Hindi: Darpan error in Hindi', await ngo.getByText('NGO दर्पण ID ऐसे लिखें: DL/2017/0123456').isVisible());
  await ngo.screenshot({ path: OUT + '/v-4-ngo-form-hi-dark.png', fullPage: true });
  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '\n      ' + r.d}`);
  const passed = results.filter(r => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
