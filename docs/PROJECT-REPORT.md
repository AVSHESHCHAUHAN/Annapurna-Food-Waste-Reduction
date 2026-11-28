# Annapurna — Project Report

*State as of 25 November 2026. Live at https://app.annapurna.my.id (API: https://api.annapurna.my.id).*

## 1. Summary

Annapurna is a food-sharing platform for India. Restaurants, caterers and shops post surplus cooked food.

- **Donations** go free to **verified NGOs**.
- **Sales** sell discounted food, which only **FSSAI-verified businesses** may post, to any **buyer** nearby.

The aim is to keep good food out of the bin and get it to people, quickly and safely, within a short distance (3–14 km).

It is an installable web app (PWA): phone first, also usable on a laptop, in **English and Hindi**. The same app is planned for the Google Play Store.

## 2. Problem and approach

- **The problem.** Large amounts of cooked food are thrown away every day while many people go hungry. Existing delivery apps sell full-price meals. They are not built for food that must be eaten within hours, for free donations to NGOs, or for proving that a food business is licensed.
- **The approach.** One listing is either a donation or a sale. The rules follow from that:
  - **Who may take it:** donations go to verified NGOs only; sales go to anyone.
  - **Who may post a sale:** only an FSSAI-licensed business.
  - **When it must be collected:** within its safe-to-eat window, enforced by the server.
  - **Handover:** the person collecting shows a QR code or a 4-digit code.
  - **Privacy:** the exact pickup address is revealed only to the person who reserved.

## 3. Users and roles

| Role | What they do |
|---|---|
| **Business** | Posts food: donations once verified; sales once verified with an FSSAI licence number. Sees a dashboard of impact, pickups waiting, a 7-day chart and live listings |
| **Buyer** | Finds discounted food nearby, reserves it, collects it with a code. Home page shows money saved and deals |
| **NGO** | Claims free donations once verified (NGO Darpan ID, or trust/society/Section 8 registration); may also buy. Home page shows meals collected and donations nearby |
| **Admin** (a flag, never chosen at sign-up) | Reviews verification documents (approve / reject with a reason), sees the admin dashboard |
| Volunteer (planned, v2) | Picks up and delivers |

Who may do what is decided in **one permission table** (`server/src/config/permissions.ts`), checked on the server for every request. A test asserts every cell of the table.

## 4. Features built (all live)

**Accounts and trust**
- Sign-up with email and password. The email is proved with a 6-digit code, delivered by Azure email.
- Log in, password reset by emailed code, log out, and "log out on all devices".
- Sessions: a short-lived access token plus a rotating refresh token in an httpOnly cookie. Replaying an old refresh token revokes the session.
- Business and NGO verification: licence or ID number plus a document upload (PDF/JPG/PNG, checked by content, up to 3 MB) into private storage. Admins approve or reject with a reason, and the decision is emailed in English or Hindi.
- **Delete account:** the person confirms with their password. Listings are withdrawn, reservations cancelled, personal data erased and the document deleted. Past orders show "Deleted account".

**Marketplace**
- **Post food.** Donation or sale, with:
  - photos, servings, cooked time, safe-until time, pickup deadline
  - veg / egg / non-veg, allergens, hot / chilled / room temperature, packed
  - area (public) and full address (private)
  - a food-safety checklist
  
  Server-side rules: food at most 24 hours since cooking, pickup before safe-until, sales at least 40% off.
- **Find food.** Within 3, 5, 8, 11 or 14 km, nearest first, with search, sort (nearest, ending soon, cheapest) and filters. Others see a listing's location rounded to about 1 km.
- **Reserve.** Accepted at once, first come first served, in one atomic update, so the same food can never be booked twice.
- **Pickup.** The person collecting shows a QR code or 4-digit code; the business enters it to confirm the handover. A tracking stepper and a "Get directions" link (Google Maps) are included.
- **No-shows.** Every minute, reservations past their pickup deadline are cancelled and the servings returned.
- **Withdrawing a listing** cancels the reservations on it.
- **Food alerts.** A Web Push notification when food is posted nearby: each device chooses its own radius, kind and veg-only, at most one alert per device every 10 minutes. Works on Android and desktop browsers, and on iPhone once the app is added to the Home Screen.
- **Support / donation page and pricing page.** Fee: 10% of a sale, minimum ₹5. NGO fee proposed, not charged yet.

**Impact** (home page, live)
- Every pickup confirmed with its code stores its weight (`quantityKg` = servings × 0.4 kg).
- The home page shows kg of food saved, meals served, CO₂ avoided, verified donors and NGOs, and a 6-month chart (India's calendar months). A signed-in person also sees "You saved X kg this month".
- Totals are computed by the database (`$group` / `$sum`; MongoDB's equivalent of SQL `SUM … GROUP BY`) from completed pickups. Nothing is typed in by hand.
- Formulas: 1 meal ≈ 0.4 kg of cooked food (the team's working figure; a published source, e.g. WRAP, is still to be confirmed before quoting one). 1 kg of food wasted ≈ 2.5 kg CO₂-equivalent: FAO (2013), *Food Wastage Footprint: Impacts on Natural Resources*, which puts food wastage at 3.3 Gt CO₂e for 1.3 Gt of food. Both factors live in one place (`server/src/config/impact.ts`), and the API returns them with the figures.

**Dashboards** (one address, `/dashboard`, per role)
- **Buyer:** money saved, servings rescued, pickups ready (code and directions), deals ending soon, best deals.
- **NGO:** meals collected, pickups ready, donations near you now, food for sale, a get-verified note.
- **Business:** impact (servings saved, earnings after fees, listings live), pickups waiting, a "Last 7 days" chart, live listings.
- **Admin:** waiting for review, food live now, pickups today, servings rescued; 7-day charts of new accounts and servings picked up; accounts by role; the verification queue.

**Experience**
- English and Hindi everywhere, including emails and notifications.
- Six colour themes: Light, Dark, Ocean, Saffron, Royal, Midnight.
- Works offline (cached app shell) and can be installed.
- Accessibility: 44 px tap targets, measured text contrast (WCAG AA), and screen-reader labels, including on the charts.

## 5. Technology stack

### Frontend: `web/`

| Area | Technology |
|---|---|
| Framework | **React 19.3**, **TypeScript 6.0** |
| Build | **Vite 8.3** |
| Styling | **Tailwind CSS 4.3**, with theme colours as CSS variables (six themes) |
| Routing | **React Router 8.5** |
| Languages | **i18next 27** with **react-i18next 18** (English and Hindi files, with the same keys) |
| Offline and installable | **vite-plugin-pwa 2.0** (Workbox service worker, web app manifest) |
| Push | Web Push API; service worker addition `web/public/push-sw.js` |
| QR codes | **qrcode-generator 2.0** (drawn as SVG) |
| Tests | **Vitest 5.1** (unit), **Playwright** (browser checks, `web/scripts/verify-*.cjs`) |

### Backend: `server/`

| Area | Technology |
|---|---|
| Runtime | **Node.js 22**, **TypeScript 5.7** |
| Web framework | **Express 4.21**, **helmet 8** (security headers), **cors**, **express-rate-limit 7** |
| Validation | **zod 3.24** |
| Database driver | **Mongoose 8.24.8** (MongoDB protocol) |
| Passwords and tokens | **bcryptjs** (hashing), **jsonwebtoken 9** (access tokens), HMAC for codes |
| Email | **@azure/communication-email 1.1** |
| File storage | **@azure/storage-blob 12.34** with **@azure/identity 4.14** (managed identity, no keys) |
| Push | **web-push 3.6.7** (VAPID) |
| Tests | Node's built-in test runner, **supertest 7**, **tsx 4** |

### Cloud and hosting (Microsoft Azure, own subscription)

| Piece | Service | Cost |
|---|---|---|
| API server | **Azure App Service** (Linux, Node 22), **Basic B1**, Central India, at `api.annapurna.my.id` | ≈ ₹1,251 / month |
| Database | **Azure DocumentDB** (Cosmos DB for MongoDB vCore), **Free tier** cluster `annapurna-db2` (since 28 Nov 2026). Databases: `annapurna` (production), `annapurna_staging`, plus development and test ones | Free tier |
| Files | **Azure Blob Storage**, account `annapurnadocs`, private containers `verification-docs` and `listing-photos` | Pay per use (small) |
| Email | **Azure Communication Services Email**, sender `DoNotReply@annapurna.my.id` | Pay per email (small) |
| Website | **Azure Static Web Apps**, Free plan, at `app.annapurna.my.id` | Free |
| Staging | A second App Service on the same B1 plan, plus a second free Static Web App (`staging.annapurna.my.id`) | No extra |
| Domain and DNS | `annapurna.my.id` at **Hostinger** | Domain fee |
| Budget | Must stay **under ₹4,000 / month** in total after credits | |

### Delivery

- **GitHub** repository, with **GitHub Actions** for CI on every pull request (server, web and legacy app checks).
- **Deploys:**
  - The server deploys on merge to `main`, signing in to Azure with **OpenID Connect**, so no password is stored. It checks `/health` after deploying.
  - The website deploys on merge to `main`.
  - Staging deploys on every push to a work branch.
- **Way of working:** each step is one pull request. CI must be green, the owner tries the step, and then it is merged. `main` is always production.

## 6. Architecture

```
 Phone / laptop browser (PWA, React)
   │  HTTPS, JSON; access token in memory; refresh token in an httpOnly cookie
   ▼
 api.annapurna.my.id  — Express on Azure App Service (Node 22)
   ├─ routes → services → repositories (memory store for tests, Mongo store for real)
   ├─ Azure DocumentDB (Mongoose; $geoNear for "nearest first")
   ├─ Azure Blob Storage (documents, food photos) via managed identity
   ├─ Azure Communication Services Email (codes, decisions)
   └─ Web Push services (Google FCM, Mozilla, Apple, Microsoft) for alerts
 app.annapurna.my.id — static files on Azure Static Web Apps (CSP, security headers)
```

**Main data** (MongoDB collections):
- **users:** role, verification status, admin flag, language. Passwords are stored only as hashes.
- **codes:** emailed codes, stored only as hashes, with an attempt counter.
- **sessions:** refresh tokens, stored only as hashes.
- **listings:** food, a GeoJSON point (2dsphere index), remaining servings, status, times.
- **claims:** reservations, with status, pickup code, quantity, total and original total.
- **push subscriptions:** a device's endpoint and keys, a point rounded to about 1 km, and its settings.

**Main API** (all under `/v1`):

| Area | Endpoints |
|---|---|
| Sign-in | `auth/register`, `verify-email`, `resend-code`, `login`, `forgot-password`, `reset-password`, `refresh`, `logout`, `logout-all`, `me` |
| Account | `account/delete` |
| Verification | `verification/document`, `verification` |
| Admin | `admin/overview`, `admin/verifications` (list, document, approve, reject) |
| Listings | `listings` (nearby, post, mine, one, cancel) |
| Orders | `claims` (reserve, mine, incoming, collect, cancel) |
| Photos | `media/photo`, `media/photos/:name` |
| Alerts | `push/key`, `push/subscriptions`, `push/test` |
| Health | `/health` |

## 7. Security and privacy

- **Permissions** are checked on the server for every request, from one table. A hidden button is never treated as protection.
- **Every read is scoped to the signed-in person** inside the data layer: guessing an id never returns someone else's data.
- **Secrets are never stored in readable form:** passwords as bcrypt hashes, codes as HMAC hashes, refresh tokens as hashes. Each emailed code allows at most 5 guesses, enforced in a single database update.
- **No account enumeration:** sign-up, reset and resend give the same answer whether or not an account exists.
- **Rate limits** on sign-in and email. The server trusts exactly one proxy, so every visitor is limited separately behind Azure.
- **Privacy of locations:**
  - Others see a listing's location rounded to about 1 km.
  - The exact address is shown only to the person who reserved.
  - Alert locations are stored rounded.
  - Alerts contain no address.
- **Documents and photos** are kept in private storage that has no keys at all (managed identity) and are served only through the API. Admins download documents; they never open them on our domain.
- **Content-Security-Policy:** only our own scripts may run, plus one inline script allowed by its hash. The CSP is checked by a test. Push is sent only to real push services, to prevent the server being used to make requests elsewhere (SSRF).
- **Delete account** erases personal data. An erased record can never be taken over again.
- **Uploads** are checked by their content, not their file name; request bodies are limited (100 KB, or 6 MB for photos).

## 8. Reliability and correctness

- **Concurrency without transactions** (the database limits them). Every booking, release, code check, token rotation and alert slot is **one guarded database update**. For example, two people racing for the last servings: exactly one wins, and there is a test for it.
- **Stock comes back exactly once:** whoever wins the reservation's own status change is the only one who returns the servings.
- **Expiry is a sweeper job, never a TTL index.** A TTL index would delete reservations without returning their stock.
- **Indexes are built at startup,** and the server refuses to start without them. Production refuses the demo databases.
- **Startup storage check:** the server logs plainly if a storage container is missing.

## 9. Testing and quality checks

| Check | What it proves | Result (25 Nov 2026) |
|---|---|---|
| Server tests (`npm test`) | Every API rule, permission cell, race and privacy rule; plus mutation checks (each guard broken on purpose to prove a test fails) | 253 tests, 252 pass, 1 needs the real database |
| `npm run test:mongo` | The same repository tests against the real Azure database | Run on a developer machine |
| Web tests (Vitest) | Logic: savings, deal strips, charts, keys, fees, themes (every colour pair in every theme), CSP hash | 105 pass |
| `verify-quality` | Every screen × role × phone/laptop × English-light/Hindi-dark: text spill, contrast, tap size, sideways scroll, console errors | 112 screens, 0 problems (312 across all six themes) |
| `verify-phone` | Language, install, offline, speed, storage blocked, film, live support page | 28/28, also run against the live site |
| `verify-auth` | Sign-up, code, log-in, reset, log out, delete account, on a real server | 22/22 |
| `verify-verification` | Documents and admin queue | 17/17 |
| `verify-market-live` | Post, find, reserve, hand over, thank-you, admin landing, impact on the home page | 11/11 |
| `verify-market` | Marketplace in test mode, the homes for each role, the chart | 17/17 |
| `verify-alerts` | Turn on, send to a real push service, show, tap, turn off, log out | 12/12 |

## 10. Costs (monthly, after free credits)

- App Service B1 is about ₹1,251.
- Static Web Apps (two sites) and the DocumentDB Free-tier cluster cost nothing.
- **What went wrong in November:** the first database cluster was created at tier M30 with zone-redundant high availability. It cost about ₹700 a day (₹2,463 in five days). A cluster at M30 or above cannot be scaled back down, so the data was copied to a new Free-tier cluster (`server/scripts/copy-database.mjs`) on 28 Nov 2026 and the M30 cluster was deleted.
- A budget alert at ₹4,000 / month in Cost Management catches the next surprise within a day.
- Storage, email and push are small and usage-based.
- Staging adds nothing (same plan).
- The cap is **₹4,000 / month** in total.
- **Before launch:** move the database to a paid tier with backups. Price to be checked.

## 11. What is next

1. **Terms and Privacy pages.** These need a contact email from the team (India's DPDP Act expects a grievance contact).
2. **Report and block:** a report button, an admin reports queue, and blocking an account.
3. **Map view with Google Maps** (see the plan in `HANDOFF-PROMPT.md` §8b).
4. **Payments** for sales (provider to be chosen).
5. **Google sign-in, SMS codes** after DLT registration, and the **zod 4** upgrade.
6. **Version 2:** volunteers, two-point handover codes, ratings.

## 12. Owner actions outstanding

- Create the `listing-photos` storage container. Until then, posting food with a photo fails.
- Set `ADMIN_EMAILS`.
- Add a fresh VAPID key pair, so alerts work.
- Optional: staging setup (`docs/STAGING.md`).
- Real UPI QR and bank details for the support page.
