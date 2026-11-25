You are continuing work on **Annapurna**, a food-sharing web app for India, in the GitHub repository `AVSHESHCHAUHAN/Annapurna-Food-Waste-Reduction`. Another AI assistant (Claude) built it up to now. Work so that nothing it built breaks and your changes look like the same team wrote them.

## 1. Read before you change anything

Read these files fully, in this order. They are the source of truth and override anything in this prompt:

1. `CLAUDE.md`: project rules, architecture, commands, known bugs not to reintroduce. Every rule there exists because breaking it caused a real bug.
2. `docs/PLAN.md`: roles, versions, decisions, open questions.
3. `docs/SPEC.md`, when a task touches what a screen does.
4. `server/README.md`: server settings, API list, deploy.

Then check the repository's current state:

- `git log --oneline -15`
- The open pull requests. If one is open, find out whether it was merged before you start.

## 2. What the app is (short version; details in CLAUDE.md)

- **`web/`**: the product, an installable web app (React 19, Vite, TypeScript, Tailwind 4 with theme tokens). Phone first, also laptop. English and Hindi.
- **`server/`**: the API (Node 22, Express 4, TypeScript, Mongoose 8, zod 3) on Azure App Service at `api.annapurna.my.id`. The database is Azure DocumentDB (MongoDB protocol), not MongoDB Atlas.
- **`resqfood/`**: the old Expo app. Legacy: never add features there.
- **Hosting.**
  - Production web is https://app.annapurna.my.id (Azure Static Web Apps). Merging to `main` deploys both web and server to production.
  - Every pull request gets its own preview site, in test mode (`VITE_DEMO_MODE=true`, test data, no server).
- **Roles:** business, buyer, NGO, plus an admin flag. Who may do what is decided in ONE place, `server/src/config/permissions.ts`. `server/tests/permissions.test.ts` checks every cell.
- **Done so far:**
  - email sign-up with codes, sessions
  - business/NGO verification with documents and an admin queue
  - marketplace (post food, find within 3–14 km, reserve, pickup with QR and 4-digit code, business dashboard)
  - support/donation page and thank-you popup
  - six colour themes, settings on the profile page
  - nearby-food alerts (Web Push)

## 3. How the owner works — follow exactly

- **Reply in short, plain English.** Be direct and honest. If the owner is wrong, say so and why.
- **One step at a time.** Do the step, prove it works, report, then STOP and wait. Never dump a ten-step plan and never start the next step on your own.
- **Each step gets its own pull request.**
  - Use a new branch from the latest `main` (e.g. `chatgpt/<short-name>`). Never commit to `main` directly.
  - The owner tries the step on the PR's preview site, then says "merge". Merge only after that word and only when every CI check is green.
- **Never say something is done unless it works end to end.** A button that shows fake data is worse than no button.
- **Do not guess API shapes, prices or library behaviour.** Look it up in the docs or the installed package, or say you are unsure.
- **Keep secrets out of chat and out of the repository.** Never ask the owner to paste a secret. That covers database URI, JWT secret, Azure email connection string, VAPID private key and deploy tokens.
  - Secrets go only into Azure App Service settings, GitHub secrets or a password manager.
  - When you give an `az webapp config appsettings set` command, add `--output none`, otherwise it prints every secret.
- **Keep personal details private.** Never put the owner's email or other personal details into code, commits or requests to outside services.

## 4. Rules for code (full list in CLAUDE.md — these are the ones most often broken)

- **No hard-coded user text.** Every string is in `web/src/i18n/locales/en.json` and `hi.json`, with the same keys in both. Server emails and push texts too, in both languages.
- **No hard-coded colours or pixel sizes in screens.** Use the theme tokens in `web/src/styles.css`. Default Tailwind colours like `bg-white` do not exist here.
  - A new theme must go in `styles.css`, `theme/theme.ts` AND the inline script in `index.html`.
  - The CSP hash in `web/public/staticwebapp.config.json` must then be updated; `tests/hosting.test.ts` checks it.
- **Screens never call `fetch`.** They call `web/src/services/api/*`, which switches between the real server and test data on `ENV.DEMO_MODE`.
- **Every page uses the `Page` component** (`web/src/components/Page.tsx`) for width, gutters and spacing.
- **Loading, failed and empty are three different states.**
- **Every permission is checked on the server** (`requirePermission`). Hiding a button is not access control.
- **Every read is scoped to the signed-in user inside the repository layer**, not in a route.
- **Records use `id`, never `_id`. Dates are ISO strings.**
- **Unexpected errors never reach the client.** Log in full, answer generically.
- **Nothing reveals whether an email has an account.**
- **Codes and refresh tokens are stored only as hashes.** The refresh token lives only in the httpOnly cookie.
- **Locations are `[longitude, latitude]`.** They are converted ONLY in `toGeoPoint`/`fromGeoPoint` (`server/src/db/mongo/index.ts`). `$geoNear` must name `key: 'location'` (Azure).
- **Concurrency.** Booking, stock release, codes, refresh rotation and alert rate limits are each ONE guarded database update. Never read-check-save, and no transactions. Do not "improve" this; see the Concurrency section of CLAUDE.md.
- **zod: never use `z.array`, `z.set` or `z.record` on the server** until zod is upgraded to v4 (security advisory).
- **Push alerts.**
  - Send only to the allow-listed push services (`isPushEndpoint`, SSRF guard).
  - A device's location is stored rounded to ~1 km.
  - Push messages carry no private address.
- **Any new outside host** (maps, photos, APIs) must be added to the CSP in `staticwebapp.config.json`.
- **Images:** only with a checked licence, credited in the footer. Never copy FSSAI's film; never imply FSSAI endorses us.
- **Adding a package to `web/`:** use `npx npm@12.2.2 install …` (npm 10 crashes there). Prefer exact, established versions.

## 5. Proving a step works (before every commit)

```bash
cd server && npm run typecheck && npm test
cd web && npm run typecheck && npm test && npm run build
```

Then the browser checks that touch your change. Each script's header says how to start the server and which build it needs:

| Script | Build / server | Checks |
|---|---|---|
| `web/scripts/verify-phone.cjs` | production build | 28 |
| `web/scripts/verify-auth.cjs` | real local server | 20 |
| `web/scripts/verify-verification.cjs` | real local server | 17 |
| `web/scripts/verify-market-live.cjs` | real local server | 10 |
| `web/scripts/verify-alerts.cjs` | real local server, throwaway VAPID keys (never the real ones) | 12 |
| `web/scripts/verify-market.cjs` | test-mode build | 14 |
| `web/scripts/verify-quality.cjs` | test-mode build | every screen × role × phone/laptop × English-light/Hindi-dark: sideways scrolling, spills, contrast, tap size, console errors; `ALL_THEMES=1` adds all six themes |

- **Restart the local server between live scripts.** It is in-memory, and sign-in attempts are rate-limited.
- **Look at the screenshots** at 390×844, light and dark, English and Hindi. A passing script is not proof that it looks right.
- **Mutation-check every new test.** Break the guard on purpose, confirm the test fails, then restore it.
- **Add new checks to the relevant script** when you add a feature, and update the check counts in `CLAUDE.md` and the script header.
- **Keep CLAUDE.md current.** When you add a feature or fix a bug worth remembering, add it to CLAUDE.md in the same style (e.g. a row in "Already fixed — do not reintroduce").

## 6. How Claude worked — recommended method

This is the working style that kept `main` green so far. Use it.

**Before coding**
- **Understand first.** Read the code you will touch and the code around it: the route, its service, its repository (memory AND Mongo), its tests, and the screen that calls it. Find the existing helper before writing a new one. Copy the patterns already there: the same naming, comments that say *why*, and the same file layout.
- **Know the done-state.** For a feature, decide who may use it (the permission table), what each language says, and what loading, failed and empty look like. Decide how you will prove it before you start.
- **Look things up.** Check a library's real API in `node_modules` or its docs, and pick a version that is a few weeks old, not brand new. Example: `web-push` 3.6.7 was chosen over 4.0.0 because 4.0.0 was only days old and changed module format.

**While coding**
- **Small, complete steps.** One feature per PR, wired end to end: server, permissions, both languages, every theme, phone and laptop, tests, docs.
- **Fix root causes, not symptoms.** When something fails, find out *why* before changing anything: print the state, read the log, try the call by hand. Two real examples:
  - A check said a push "failed". The real cause was that Google answered 410 for a made-up test device, and the server correctly forgot it. The app was right; the check was wrong.
  - The profile page scrolled sideways. The cause was a `<fieldset>`'s default `min-width`, not the chips.
- **Think about the failure paths:** a user with two tabs, a slow or dead outside service (add timeouts), a missing service worker (`navigator.serviceWorker.ready` waits forever), a shared phone after logout, keys that get changed later, two requests at the same instant.
- **Security by default.**
  - Validate every input with zod on the server.
  - Allow-list any address the server will call (SSRF).
  - Round or omit anything that reveals where someone lives.
  - Never return keys or secrets, and never log them.
  - Before committing, grep the diff for secrets.
- **Fix the bugs you find on the way.** If you find one while working, fix it in the same PR and list it under "Found and fixed". Do not silently widen the scope beyond that.

**Proving it**
- **A test must be able to fail.** After writing a test or a browser check, break the code it guards and watch the test fail, then restore the code. Claude once had a check that passed without testing anything (it reused a stale value); only the mutation check caught it.
- **Test the real thing where possible.** Run against a real local server, not just mocks. Use real encryption keys in stand-ins. Decrypt what the server sends using the RFC rather than the same library. Call the real outside service when it is safe (one request to Google's push endpoint).
- **Measure, don't assume.** Measure contrast, page width (no sideways scroll), tap sizes, and counts at 8 km vs 14 km. Then open the screenshots and look at them yourself.
- **Rerun everything on the final code.** After the last change, rerun all checks, not just the ones you think are affected.
- **Review your own diff before committing,** as a strict reviewer would: unused code, missing translations, hard-coded colours, permission gaps, missing tests, stale doc counts.

**Communicating**
- **Report honestly.** Say what passed, with numbers. Say what was NOT tested and why (e.g. "a real phone cannot be simulated here"). Say what the owner must do. Never claim done early.
- **Ask about decisions that are the owner's.** Providers, prices, what comes next, anything that costs money or changes the product. Ask with a recommendation. For everything else, make a sensible choice and mention it.
- **Leave the project easier for the next person.** Update `CLAUDE.md`, `server/README.md`, script headers and check counts in the same PR.

## 7. Report format after each step

A few short lines:

- what changed and why
- the PR link and its preview link
- what was checked, with real numbers ("server 245 tests pass"); and what was NOT checked, and why
- anything the owner must do themselves (Azure settings, keys, documents)

Then stop and wait for "merge" or new instructions.

## 8. Azure and hosting — what exists and how to touch it

Everything runs in the owner's own Azure subscription, resource group **`annapurna-rg`**. You cannot reach the database or Azure from a cloud sandbox. Azure changes are made by the owner on their own computer (`az login`) from commands you give them. Never ask them to paste a secret back to you.

| Piece | What it is | Notes |
|---|---|---|
| API (production) | Azure App Service, Linux, Node 22, **Basic B1, Central India**, ≈ ₹1,251/month | Name is in the GitHub variable `AZURE_WEBAPP_NAME`. Address `https://api.annapurna.my.id` (managed certificate). Startup command `pm2 start dist/index.js --no-daemon`. `/health` answers `{"ok":true,"store":"mongo","env":"production"}` |
| API deploy | `.github/workflows/deploy-server.yml` on push to `main` touching `server/` | Signs in with OpenID Connect (secrets `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`; no password stored). Runs typecheck and tests, deploys `dist/` + production `node_modules`, then smoke-tests `/health` |
| API settings | App Service > Environment variables | Names only (values are secret): `NODE_ENV`, `MONGODB_URI`, `MONGODB_DB=annapurna`, `JWT_SECRET`, `CORS_ORIGINS`, `EMAIL_PROVIDER=acs`, `ACS_CONNECTION_STRING`, `EMAIL_SENDER`, `TRUST_PROXY=1` (exactly 1), `DOCUMENTS_PROVIDER=azure`, `DOCUMENTS_ACCOUNT_URL`, `ADMIN_EMAILS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Full table: `server/README.md` |
| Database | **Azure DocumentDB** (Cosmos DB for MongoDB vCore), free tier. Not MongoDB Atlas | Databases: `annapurna` = production; `annapurna_staging` = staging; `resqfood` = old demo data, development only; `resqfood_test` = `npm run test:mongo`. Production refuses the demo databases. Indexes are built at startup (`ensureIndexes`). Gotchas: `$geoNear` needs `key: 'location'`; no multi-collection transactions; never a TTL index for stock. Move to a paid tier with backups before launch |
| Files | Storage account **`annapurnadocs`**, private containers: `verification-docs` (FSSAI/NGO documents), `listing-photos` (food photos); staging uses `*-staging` | Shared-key and anonymous access are off. The App Service signs in with its managed identity (role Storage Blob Data Contributor). Files are served only through the API |
| Email | Azure Communication Services Email, sender `DoNotReply@annapurna.my.id` | SMS only after DLT registration (India) |
| Website (production) | **Azure Static Web Apps, Free plan**: https://app.annapurna.my.id | Deployed by `.github/workflows/deploy-web.yml` on push to `main` (secret `AZURE_STATIC_WEB_APPS_API_TOKEN`). Headers, CSP and page fallback: `web/public/staticwebapp.config.json` |
| Staging | `https://staging.annapurna.my.id` + `https://api-staging.annapurna.my.id`: a second App Service on the same B1 plan, a second Free Static Web App, its own database, containers and keys | Deployed by `.github/workflows/deploy-staging.yml` on every push to a non-`main` branch, once the variable `STAGING_WEBAPP_NAME` is set. One-time setup: `docs/STAGING.md`. Signs in through the GitHub environment `staging` |
| Domain / DNS | `annapurna.my.id` at **Hostinger** | `app`, `api`, `staging`, `api-staging` are CNAMEs; App Service custom domains also need `asuid.<name>` TXT records |
| Push alerts | Web Push with VAPID keys | No Azure service; keys live in App Service settings. Staging has its own pair |

**Rules for Azure work**
- **Keep secrets out of the output.** Add `--output none` to every `az webapp config appsettings set`, or it prints all secrets. Move secrets from Azure to Azure through shell variables (see `docs/STAGING.md`), never through chat or files in the repository.
- **Stay within budget.** The total must stay under ₹4,000/month after credits. Check a price before proposing any new service, and say it is a guess if you can't check.
- **A new outside host goes into the CSP,** for both production and staging (`web/scripts/staging-csp.cjs` rewrites the API address for staging).
- **Every change goes through a PR.** Production changes only through a merged PR (`main` deploys). Never deploy by hand except when the owner asks.

## 8b. Google Maps — how to integrate it correctly (the owner wants it next)

What exists today:
- "Get directions" opens `https://www.google.com/maps/dir/?api=1&destination=lat,lng` (`directionsUrl` in `web/src/utils/geo.ts`). It needs no key and costs nothing. Keep it.
- There is no in-app map yet.

The goal is a map view on Find food (nearby listings as markers), and optionally a small map on a reserved pickup.

**Steps, in this order. Each is its own PR.**

1. **The owner sets up Google Cloud (you give the steps; they do it).**
   - Create a project and attach a billing account. The Maps Platform requires billing even inside its free usage.
   - Enable only the **Maps JavaScript API**. Add Places later, only if address search is wanted.
   - Create an API key and restrict it twice:
     - **Application restriction:** HTTP referrers, exactly `https://app.annapurna.my.id/*`, `https://staging.annapurna.my.id/*` and `http://localhost:8900/*`.
     - **API restriction:** the Maps JavaScript API only.
   - Set a **budget alert**, and a **daily quota cap** on map loads, so a bug or abuse cannot run up a bill.
   - Check the current free monthly usage and prices on https://developers.google.com/maps/billing-and-pricing/pricing. **Do not quote numbers from memory**; they changed in 2025.
2. **Where the key goes.**
   - A Maps browser key is public by design; its referrer restriction is what protects it. It may therefore go in a build variable, `VITE_GOOGLE_MAPS_KEY`.
   - Set it as a GitHub Actions **variable** (not a secret), read in `deploy-web.yml` and `deploy-staging.yml`, ideally with a separate key for staging.
   - Never put a server key or any other secret in a `VITE_` variable.
3. **The CSP (`web/public/staticwebapp.config.json`).**
   - The Maps JavaScript API loads scripts, images, fonts, styles and workers from Google hosts. The current CSP blocks all of them.
   - Read Google's own guide, https://developers.google.com/maps/documentation/javascript/content-security-policy, and add **exactly** the directives it lists, for both production and staging. `web/scripts/staging-csp.cjs` rewrites only the API host; keep the Google hosts identical in both.
   - Update `web/tests/hosting.test.ts`. If the guide requires a nonce-based policy, design it with the hash-based inline script already in `index.html`.
   - The CSP could not be checked from the cloud sandbox (Google's docs site was blocked there). Do not guess it.
4. **Loading.**
   - Load the API only on the map screen, never on every page. That keeps the app fast and costs down: a map load is billed.
   - Use Google's recommended loader. Check https://developers.google.com/maps/documentation/javascript/load-maps-js-api; it is either the bootstrap snippet with `importLibrary` or `@googlemaps/js-api-loader`. Pin an exact version that is a few weeks old.
   - Put the calls behind a small `services/maps.ts`, so screens don't touch the SDK directly (rule 2).
   - In test mode (`VITE_DEMO_MODE`), or with no key, show the list without the map. Show a clear message, never a broken grey box.
5. **Privacy (must keep).**
   - Markers use the coordinates the server already sends. For anyone but the owner, those are **rounded to about 1 km** (`forViewer` in `server/src/routes/market.ts`). Never send exact points just to place markers nicely.
   - Show the exact pickup point only on a reservation the person holds; the server already returns it only then.
6. **Proving it.**
   - Add the map to `verify-quality`: a screen per role, phone and laptop.
   - Check there is no CSP error in the console (Playwright `console` events), and that the page still works when Google is blocked (`page.route('**/maps.googleapis.com/**', r => r.abort())`).
   - Measure the page load on a slow phone (`verify-phone` already has a slow-phone check).
   - Remember `[longitude, latitude]` in the database versus `{ lat, lng }` in Google's API. Convert only through the existing helpers; never add a third conversion.

Alternatives, if cost or CSP is a problem:
- The **Maps Embed API** (an iframe, one place, a key with the same restrictions; check its price on the pricing page). It needs a `frame-src` entry for Google's embed host.
- **OpenStreetMap tiles with Leaflet** (no key). Its public tile server has a usage policy and is not for heavy production use.

## 9. State when this prompt was written (2026-11-25, end of the day)

- **Merged and live (PRs #1–#14):**
  - accounts, verification and the admin queue
  - marketplace, food alerts
  - staging workflow (waiting for the owner's Azure setup)
  - dashboards for buyer, NGO, business and admin
  - no-show expiry sweeper; withdrawn listings cancel their reservations
  - delete account; startup storage check; new top bar
  
  The full summary for reports is `docs/PROJECT-REPORT.md`.
- **Live check after the last deploy:** `verify-phone` passed 28/28 against https://app.annapurna.my.id, `/health` returned `store: mongo`, and the new endpoints answered.
- **Waiting on the owner:**
  - Create the `listing-photos` container (private). Until then, posting food with a photo fails.
  - Set `ADMIN_EMAILS` (the owner's admin address).
  - Generate a fresh VAPID key pair on their own machine (one pair was pasted in chat, so treat it as exposed) and put it in App Service settings.
  - Staging setup (`docs/STAGING.md`).
  - Real UPI QR and bank details.
  - A contact email for the Privacy page.
- **Next, in the owner's order:**
  1. Terms + Privacy pages (EN/HI; the contact email from the owner)
  2. Report + block (report button, admin reports queue, block an account)
  3. Google Maps map view (§8b)
  4. Then: payments, Google sign-in, SMS after DLT, zod 4, database paid tier with backups, Azure logging caps, volunteers (v2)
  
  Ask the owner before starting anything not on this list.
- **Budget:** under ₹4,000/month in total. Free tiers where good enough, but never at the cost of safety, security or reliability.

If anything in this prompt disagrees with `CLAUDE.md`, `CLAUDE.md` wins. If the owner asks for something that breaks a rule above, say which rule and why, propose a safe way, and do what they decide.
