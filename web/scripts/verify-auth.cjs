/**
 * Sign-in checks against a REAL server, not test data. Run after any change
 * to accounts (22 checks: sign-up, code, log-in, reset, log out, cookie, delete account).
 *
 *   cd server && EMAIL_PROVIDER=log npm run dev > /tmp/annapurna-server.log 2>&1
 *   cd web && VITE_API_URL=http://localhost:4000 npm run build && npm run preview
 *   SERVER_LOG=/tmp/annapurna-server.log node scripts/verify-auth.cjs [screenshot-dir]
 *
 * Codes are read from the server's log (EMAIL_PROVIDER=log prints them).
 * The server allows 20 sign-in attempts per IP per 15 minutes, so restart it
 * between runs. Then LOOK at the screenshots.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || require('path').join(process.cwd(), 'verify-output');
fs.mkdirSync(OUT, { recursive: true });
const LOG = process.env.SERVER_LOG || '/tmp/annapurna-server.log';
const BASE = (process.env.VERIFY_URL || 'http://localhost:8900').replace(/\/$/, '');
const results = []; const check = (n, ok, d = '') => results.push({ n, ok: !!ok, d });
const lastCode = (email) => { const text = fs.readFileSync(LOG, 'utf8'); const parts = text.split(`[email to ${email}]`); const last = parts[parts.length - 1]; const m = last.match(/\b(\d{6})\b/); return parts.length > 1 && m ? m[1] : null; };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-IN' });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) errors.push(m.text()); });
  // Signing in lands on the role's home (a business: its dashboard); the
  // account details are one tap away, on the profile page.
  const toAccount = async () => {
    await page.waitForURL('**/dashboard');
    await page.locator('header a[href="/account"]').click(); await page.waitForURL('**/account');
    // The address changes before the new screen is drawn: wait for the screen.
    await page.getByRole('heading', { name: 'Your account' }).waitFor();
  };
  await page.goto(BASE + '/'); await page.waitForURL('**/language');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('link', { name: 'Create an account' }).first().click();
  await page.waitForURL('**/signup');
  // Rules first: empty submit shows field errors, no request
  await page.getByRole('button', { name: 'Create account' }).click();
  check('Empty form: name error shown', await page.getByText('Please enter your name.').isVisible());
  check('Empty form: cursor moved to the name field', await page.evaluate(() => document.activeElement?.id === 'name'));
  await page.getByLabel('Share food as a business').check();
  await page.getByLabel('Your name').fill('Meena Sharma');
  await page.getByLabel('Business name').fill('Sharma Dhaba');
  const email = `meena${Date.now()}@example.com`;
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('longenough1');
  await page.screenshot({ path: OUT + '/e2e-1-signup-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/verify');
  check('Sign-up goes to the code screen, naming the address', await page.getByText(email).isVisible());
  await page.waitForTimeout(300);
  const code = lastCode(email);
  check('Server sent a code by (log) email', !!code, String(code));
  await page.getByLabel('6-digit code').fill('000000');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('alert').waitFor();
  check('Wrong code: translated error, not the server text', (await page.getByRole('alert').innerText()).startsWith('That code is wrong or has expired'));
  await page.getByLabel('6-digit code').fill(code.slice(0, 3) + ' ' + code.slice(3));
  await page.getByRole('button', { name: 'Confirm' }).click();
  await toAccount();
  check('Right code (with a space) signs in', await page.getByRole('heading', { name: 'Sharma Dhaba' }).isVisible());
  check('Business shows its verification state', await page.getByText('Not verified yet.', { exact: false }).isVisible());
  await page.screenshot({ path: OUT + '/e2e-2-account-en.png', fullPage: true });
  // Reload: the httpOnly cookie restores the session
  await page.reload(); await page.getByRole('heading', { name: 'Sharma Dhaba' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Reload keeps you signed in (refresh cookie)', await page.getByRole('heading', { name: 'Sharma Dhaba' }).isVisible());
  const cookies = await ctx.cookies('http://localhost:4000/v1/auth/refresh');
  const rt = cookies.find(c => c.name === 'ap_rt');
  check('Refresh token is an httpOnly cookie', rt && rt.httpOnly, JSON.stringify(rt));
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  check('No token in browser storage', !/eyJ|token/i.test(stored), stored);
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.waitForURL('**/login');
  await page.reload(); await page.waitForTimeout(800);
  check('Log out goes to the log-in screen', page.url().endsWith('/login'), page.url());
  // Signed out, the profile page offers log in and the settings, and nothing of the account.
  await page.goto(BASE + '/account'); await page.getByRole('heading', { name: 'Welcome' }).waitFor({ timeout: 8000 }).catch(() => {});
  check('After log out, the profile page shows log in, not the account', (await page.getByRole('heading', { name: 'Welcome' }).isVisible()) && (await page.getByRole('heading', { name: 'Sharma Dhaba' }).count()) === 0, page.url());
  await page.goto(BASE + '/login');
  await page.getByLabel('Email').fill(email); await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.getByRole('alert').waitFor();
  check('Wrong password: clear error', (await page.getByRole('alert').innerText()) === 'That email or password is not right.');
  await page.screenshot({ path: OUT + '/e2e-3-login-error-en.png', fullPage: true });
  // Forgot -> reset with the emailed code
  await page.getByRole('link', { name: 'Forgot password?' }).click(); await page.waitForURL('**/forgot');
  check('Forgot keeps the typed email', (await page.getByLabel('Email').inputValue()) === email);
  await page.getByRole('button', { name: 'Send code' }).click(); await page.waitForURL('**/reset');
  await page.waitForTimeout(300);
  const resetCode = lastCode(email);
  check('Reset code emailed (a different one)', resetCode && resetCode !== code, `${resetCode} vs ${code}`);
  await page.getByLabel('6-digit code').fill(resetCode); await page.getByLabel('New password').fill('brand-new-pass');
  await page.getByRole('button', { name: 'Save new password' }).click();
  await toAccount();
  check('Reset signs you in', await page.getByRole('heading', { name: 'Sharma Dhaba' }).isVisible());
  await page.getByRole('button', { name: 'Log out on all devices' }).click(); await page.waitForURL('**/login');
  await page.getByLabel('Email').fill(email); await page.getByLabel('Password', { exact: true }).fill('brand-new-pass');
  await page.getByRole('button', { name: 'Log in', exact: true }).click(); await toAccount();
  check('New password works; log out everywhere then log in again', await page.getByRole('heading', { name: 'Sharma Dhaba' }).isVisible());
  // Unverified log-in goes to the code screen
  await page.getByRole('button', { name: 'Log out', exact: true }).click(); await page.waitForURL('**/login');
  await page.goto(BASE + '/signup'); const email2 = `ravi${Date.now()}@example.com`;
  await page.getByLabel('Your name').fill('Ravi'); await page.getByLabel('Email').fill(email2); await page.getByLabel('Password', { exact: true }).fill('longenough2');
  await page.getByRole('button', { name: 'Create account' }).click(); await page.waitForURL('**/verify');
  await page.goto(BASE + '/login'); await page.getByLabel('Email').fill(email2); await page.getByLabel('Password', { exact: true }).fill('longenough2');
  await page.getByRole('button', { name: 'Log in', exact: true }).click(); await page.waitForURL('**/verify');
  // The message arrives with the screen, a moment after the address changes: wait for it, don't sample once.
  check('Unconfirmed account: log in leads to the code screen', await page.getByText('Please confirm your email first', { exact: false }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  // Delete account: wrong password refused; right one erases it for good.
  await page.goto(BASE + '/login'); await page.getByLabel('Email').fill(email); await page.getByLabel('Password', { exact: true }).fill('brand-new-pass');
  await page.getByRole('button', { name: 'Log in', exact: true }).click(); await toAccount();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.getByLabel('Your password, to confirm').fill('not-my-password');
  await page.getByRole('button', { name: 'Delete my account for good' }).click();
  await page.getByText('That email or password is not right.').waitFor({ timeout: 8000 }).catch(() => {});
  check('Delete account: a wrong password is refused, the account stays', (await page.getByText('That email or password is not right.').isVisible()) && page.url().endsWith('/account'));
  await page.screenshot({ path: OUT + '/e2e-5-delete-account.png', fullPage: true });
  await page.getByLabel('Your password, to confirm').fill('brand-new-pass');
  await page.getByRole('button', { name: 'Delete my account for good' }).click();
  await page.waitForURL(BASE + '/');
  await page.goto(BASE + '/login'); await page.getByLabel('Email').fill(email); await page.getByLabel('Password', { exact: true }).fill('brand-new-pass');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.getByText('That email or password is not right.').waitFor({ timeout: 8000 }).catch(() => {});
  check('Deleted for good: that email and password no longer log in', await page.getByText('That email or password is not right.').isVisible());
  check('No errors in the console', errors.length === 0, errors.join(' | '));
  // Hindi, dark
  const hctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, locale: 'hi-IN', colorScheme: 'dark' });
  const h = await hctx.newPage(); await h.goto(BASE + '/'); await h.waitForURL('**/language');
  await h.locator('input[value="hi"]').check(); await h.getByRole('button', { name: 'जारी रखें' }).click().catch(async () => { await h.locator('button[type=button], button').last().click(); });
  await h.goto(BASE + '/signup'); await h.getByLabel('व्यवसाय के रूप में खाना दें').check();
  await h.locator('button[type=submit]').click();
  check('Hindi: errors in Hindi', await h.getByText('कृपया अपना नाम लिखें।').isVisible());
  await h.screenshot({ path: OUT + '/e2e-4-signup-hi-dark.png', fullPage: true });
  await browser.close();
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.n}${r.ok ? '' : '\n      ' + r.d}`);
  const passed = results.filter(r => r.ok).length;
  console.log(`\n${passed}/${results.length} passed`);
  if (passed !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
