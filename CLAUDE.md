# CLAUDE.md — Annapurna

Food-sharing platform for India. **Direction changed on 2026-11-23 — the
full plan is [`docs/PLAN.md`](docs/PLAN.md). Read it first.**

- An installable web app (PWA), phone first, also laptop. Listed on the
  Play Store before launch (same app). Design approved 2026-11-23.
- English + Hindi at launch; more Indian languages once reviewed.
- Every listing is **either a donation or a sale**, chosen at posting.
  Donations go only to verified NGOs; sales only from FSSAI-verified
  businesses, to any buyer. Homes donate, never sell.
- No barcode scanning.

| Role (`accountType`) | Does |
|---|---|
| Business (`business`) | Posts food: donations once verified, sales once verified **with an FSSAI number** |
| Buyer (`buyer`) | Buys cheap surplus nearby; as a household, donates sealed packaged food and dry groceries (never cooked) to NGOs. Stored as `consumer` by the first app; read as `buyer` |
| NGO (`ngo`) | Claims donations once verified; may also buy |
| Volunteer | Picks up and delivers (v2) |
| Admin (`isAdmin` flag) | Verifies, moderates, reports. Never chosen at sign-up: `npm run admin:grant -- email`, or on the live server `ADMIN_EMAILS` (applied at start and when a listed address proves its email) |

Who may do what is decided in ONE place, `server/src/config/permissions.ts`;
routes use `requirePermission(action)` after `requireAuth`, and
`tests/permissions.test.ts` asserts every cell of the table.

Listings are visible within a chosen radius (3/5/8/11/14 km, default 8, **max 14**), nearest first. The goal is a real app, not
a demo: a button that shows fake data is worse than no button.

## Layout

```
resqfood/          LEGACY Expo app. Kept until the new web app replaces it.
                   Do not add features here.
server/            the API — Node 22, Express 4, TypeScript, Mongoose 8, zod.
                   Evolved, not rewritten (see docs/PLAN.md §11).
docs/PLAN.md       the plan: roles, versions, OTP design, services, open decisions
```

The new PWA frontend lives in `web/` (React + Vite + TypeScript).
Rules below that name Expo paths apply to the legacy app only; the
principle behind each applies to the new one.

Database: **Azure DocumentDB** (formerly Cosmos DB for MongoDB vCore), free tier,
in our own Azure subscription — **Azure, not MongoDB Atlas**. "MongoDB" in the
code means the protocol: Azure DocumentDB speaks it, so the server uses the
standard MongoDB driver (Mongoose). Databases in the one cluster:
**`annapurna` = production** (started empty, decided 2026-11-23);
`resqfood` = old demo data, including demo accounts whose password is in the
README, development only; `resqfood_test` = `npm run test:mongo`. Production
refuses the two demo databases and `seed:import` refuses everything else
(`DEVELOPMENT_DATABASES` in `config/env.ts`). The server builds missing
indexes at startup (`ensureIndexes`) and will not start without them.
API hosting: Azure App Service (Linux, Node 22, **Basic B1, Central India**,
≈ ₹1,251/month — approved 2026-11-23) at `api.annapurna.my.id`, deployed by
`.github/workflows/deploy-server.yml` (OIDC sign-in, no stored password; idle
until the `AZURE_WEBAPP_NAME` variable is set). Settings: `server/README.md`.
Photos: Azure Blob Storage (phase 2). Verification documents (FSSAI
licences, NGO certificates): private container `verification-docs` in storage
account `annapurnadocs`; shared-key and anonymous access are off, and the
server signs in with the App Service's managed identity (Storage Blob Data
Contributor). Admins download them only via `/v1/admin/verifications/:id/document`.
Domain: **annapurna.my.id** (Hostinger DNS). App: https://app.annapurna.my.id.
Web hosting: **Azure Static Web Apps, Free plan** — `main` deploys to
production (https://app.annapurna.my.id, also
https://agreeable-stone-0ae9ae300.5.azurestaticapps.net). **Staging**
(`docs/STAGING.md`, `.github/workflows/deploy-staging.yml`): every push to a
work branch deploys the real app to https://staging.annapurna.my.id with its
own server (`api-staging.annapurna.my.id`, same App Service plan), database
`annapurna_staging`, storage containers and keys. Until the
`STAGING_WEBAPP_NAME` variable is set, pull requests get a test-mode preview
instead (`.github/workflows/deploy-web.yml`).
Headers, CSP and page fallback: `web/public/staticwebapp.config.json`. The
CSP allows one inline script by hash; `tests/hosting.test.ts` fails if
`index.html`'s inline script changes without updating the hash. That script
picks the theme: a palette (saffron — the default —, royal, teal, graphite)
in light or dark, `data-theme="saffron-light"` etc., saved as
`annapurna.palette` + `annapurna.mode` (older single-key choices are carried
over). A new palette goes in `styles.css` (light AND dark block),
`theme/theme.ts` and that script; `tests/themes.test.ts` checks every
colour pair in every theme and that the script picks what the app picks. A new
third-party host (API, maps, photos) must be added to the CSP. The only
framed site is YouTube's privacy-enhanced player (`frame-src`), for FSSAI's
film on the home page; it loads only after a tap (`web/src/lib/film.ts`).
We never copy the film. Fonts (redesign, 2026-11-26): Plus Jakarta Sans (Latin) and Noto Sans
Devanagari (Hindi, ₹), self-hosted from `web/src/assets/fonts` (OFL, texts in
`web/public/licences/`), never inlined (`assetsInlineLimit`, CSP `font-src
'self'`) and precached for offline. Every panel uses the `card` utility
(`styles.css`), never its own border/background/shadow list. Dark feature
bands (home hero, invitations, impact cards) use the `blend` utility: each
palette's own three-tone gradient (`--blend-from/via/to`) with two soft glows;
text on it is contrast-tested at every stop. Never a flat orange band.
Home photos (`web/src/assets/home`) are from
Wikimedia Commons; their licences require the credits in the page footer
(and the GFDL text, `web/public/licences/`). Check a licence before adding one.
Codes: **email** via Azure Communication Services Email until DLT
registration is approved (decided 2026-11-23),
then SMS (MSG91 or similar, price check pending). Handover codes are in-app,
never SMS. Push: Web Push (legacy app: Expo push).

## Commands

```bash
# Server — both must pass before any commit
cd server && npm run typecheck && npm test
npm run admin:grant -- someone@example.com [--revoke]   # real database

# Web app (the product) — all three must pass before any commit
cd web && npm run typecheck && npm test && npm run build
npm run preview                    # serves the production build on :8900
node scripts/verify-phone.cjs      # 28 phone checks + screenshots (production build; needs Playwright)
node scripts/verify-auth.cjs       # 22 sign-in checks (incl. delete account) against a real local server (see its header)
node scripts/verify-verification.cjs  # 17 verification + admin-queue checks (see its header)
node scripts/verify-market-live.cjs   # 18 post/find/reserve/handover/thank-you/rating/refusal/history/impact/business-profile/restaurant checks on a real local server
node scripts/verify-alerts.cjs        # 16 notification checks on a real local server, throwaway VAPID keys (see its header)
node scripts/verify-market.cjs        # 29 marketplace checks in test mode (preview build)
node scripts/verify-quality.cjs       # every screen x role x phone/laptop x EN-light/HI-dark: spill, contrast, tap size, errors (test mode)

# Legacy Expo app — no new features
cd resqfood && npm run typecheck
```

Adding a package to `web/`: use `npx npm@12.2.2 install …`. npm 10 crashes
(`Cannot read properties of null (reading 'edgesOut')`) resolving vitest's
optional peers. `npm ci` with npm 10 (CI) reads the lockfile and works.

`EXPO_PUBLIC_DEMO_MODE=true` runs the app entirely on-device with mock data.
Web: `VITE_DEMO_MODE=true` does the same, with a banner on every screen.
Pull-request previews build with it (they are a different site from the
server, so its cookie can't reach them); `main` builds with
`VITE_API_URL=https://api.annapurna.my.id` (`deploy-web.yml`).
The server with no `MONGODB_URI` uses an in-memory store (refused in production).

**Marketplace (2026-11-24):** discover, listing, post food, pickups (QR +
4-digit code), business dashboard, support (UPI QR from
`web/public/donate-qr.png`, bank details in `web/src/config/donation.ts`,
filled only from the team's own papers; the test site and staging
(`ENV.SAMPLE_PAYMENTS`: `VITE_DEMO_MODE`, or `VITE_SITE=staging` set by
`deploy-staging.yml`) show the team's draft details under "Sample details –
do not pay", which cannot move money: the IFSC is not valid and the QR is
plain text, `donation.test.ts`. Until `LIVE_BANK` is filled, production shows
the same samples (decided 2026-12-02); once it is, production shows only
the real details), pricing. Previews run it on test data; production
talks to the server's `/v1/listings`, `/v1/claims` and `/v1/media/photo(s)`
(`services/market.ts`, `routes/market.ts`, `routes/photos.ts`). Claims are
accepted at once (first come, first served); the pickup code and private
address are written in that same guarded update. Food photos live in the
private container `listing-photos` (same storage account) and are served by
the server. Fees live in ONE place, `web/src/lib/fees.ts` (10% of a sale, min
₹5; NGOs without a Darpan ID: 2 free donations, then ₹29 per pickup — proposed,
not charged yet; payments come later).

**Dashboards (2026-11-25):** one address, `/dashboard`, and each role gets its
own home (`DashboardPage` picks by `accountType`; everyone starts there).
Buyers and NGOs share one config-driven page (`BuyerDashboard.tsx`). Buyer:
money saved and servings rescued, computed on read
from collected claims (`originalTotal`, copied from the listing's
`originalPrice` at claim time), pickups ready with code and directions, deals
ending soon and best deals within 14 km. NGO: meals collected, pickups
ready, donations near it now, food for sale, a verify-first note. Business:
impact, pickups waiting, a 7-day chart of servings picked up
(`lastSevenDays`, local days, from `collectedAt`), live listings. Admin: `/admin` is the admin dashboard and where
admins land after signing in (`homeFor(…, isAdmin)`; the menu swaps "Support
us" for "Admin", `navFor`): stat cards, 7-day charts of new accounts and
servings picked up (`lastSevenIndianDays`, Indian calendar days, from
`GET /v1/admin/overview` → `week`), accounts by role, then the verification
queue. Counts only, nothing personal (`repos.stats`). No-shows: `sweepExpiredClaims` runs
every minute (`index.ts`) and cancels open claims past their pickup deadline,
releasing stock only after winning the claim's guarded status change.
Withdrawing a listing (`withdrawListing`) cancels its open reservations.
**Pickup point (2026-11-26):** a listing's location is never guessed. The post
form's `PickupPoint` sets it from the phone (precise, fresh, accuracy shown,
"rough" warning over 150 m) or a pasted Google Maps link/coordinates
(`lib/location.ts` `parseLocation`), with "Check on Google Maps"; no point,
no post. The last point is remembered per device. Client and server refuse
points outside India (this also catches latitude/longitude swapped). Before
this, a denied location silently posted food at the default centre.

**Delete account (2026-11-25):** Account > "Delete my account" asks for the
password again, then `POST /v1/account/delete` (`services/accountDeletion.ts`)
withdraws their listings, cancels their reservations, takes their name and
phone off every order (`claims.forgetParty`), ends sessions and alerts,
deletes the verification document and erases the user record
(`users.erase`: nothing personal, `deletedAt` set, address free again). An
erased record can never be revived by a sign-up or Google (guarded in the
same update). At startup the server logs `[storage] container "…" is
missing` if a storage container does not exist (photos once failed silently).

**Order notifications + live timers (2026-11-26):** every role may turn on
notifications (Account > Notifications); a device's `orders` flag covers the
person's own orders. `OrderEvent`s from `services/market.ts` (reserved,
cancelled by the claimant → the business; withdrawn, expired, a reminder 30
min before pickup closes → the claimant) go through `notifyOrder`; never the
pickup code (lock screens). Reminders are sent once per claim by a guarded
update (`markReminded`), from the sweeper. Countdowns tick every second in
the last hour (`tickEvery`).

**Impact (2026-11-26):** a confirmed handover stores `quantityKg` (servings ×
`KG_PER_MEAL` 0.4; `CO2_KG_PER_KG_FOOD` 2.5, FAO 2013 — both ONLY in
`server/src/config/impact.ts`; `web/src/lib/impact.ts` copies them for test
mode and `tests/impact.test.ts` fails if they differ). `GET /v1/impact`
(public, nothing personal, `max-age=60`) and `GET /v1/impact/me` (no-store)
are summed by the database (`$group`/`$sum`; older pickups without
`quantityKg` count servings × 0.4). Months are India's: the route passes each
month's start instant and the stores bucket by ISO string comparison, never
by slicing the UTC date. Shown at the top of the home page
(`components/ImpactStrip.tsx`).

**Business profiles (2026-11-28):** one per business (`businessprofiles`,
2dsphere on `location`): type, cuisines, features, address + landmark + area +
city + state + PIN, map point (the post form's `PickupPoint`), hours per
weekday in India time (close before open = past midnight), holidays, phone,
WhatsApp, GSTIN (format + check character, `utils/business.ts`), payment
options, own Zomato/Swiggy page links (links only: we never show their
ratings — no API, against their terms). `PUT/GET /v1/business/profile`
(`edit_business_profile`, any business, verified or not). Lists arrive as
named yes/no flags (no `z.array`). Public view (`publicBusiness`): never the
street address, landmark, phone, WhatsApp or GSTIN; point rounded ~1 km,
distance 100 m. `GET /v1/businesses` (Restaurants tab in Find food) =
`$geoNear` + plain-text name/area/city match (escaped), **verified
businesses only**; `GET /v1/businesses/:id` = `/b/:id` page with live food.
Open now / today's hours are computed on read in India time
(`web/src/lib/business.ts`). The app's lists mirror the server's
(`tests/business-lists.test.ts`). Account deletion removes the profile.

**Food tags, offers, Find food filters (2026-11-28):** a listing may carry
`tags` (FOOD_TAGS: healthy, no oil, low oil — not both —, no maida, no
cornflour, Jain, no onion-garlic, high protein, sugar-free), declared by the
business and always shown as "declared"; checked with `boundedList` (no
`z.array`). A sale may be an `offer`: `bogo` (1+1) or `combo` (needs
`offerNote`, what is in it); the price is per deal and the 40%-off rule still
applies. Find food shows only search + a distance switch + "Filters"; sort,
kind, veg and tags hide behind it with defaults (nearest, all, both). "Super
offers" (`lib/food.ts superOffers`): 1+1 and combos first, then 60%+ off.
Layout lessons: a scrolling row inside a CSS grid needs `grid-cols-1`
(minmax(0,1fr)) or the page widens; a card holding `sr-only` text must be
`relative`, or the hidden text escapes a scrolling strip and widens the page.

**Household donations (2026-12-01):** individuals (`buyer`,
`post_home_donation`) give **sealed packaged food or dry groceries, never
home-cooked**, free, to verified NGOs only: `POST /v1/listings/home`
(`postHomeDonation`), page `/donate` (dashboard card, Account shortcut).
Rules (server, mirrored in `web/src/lib/homeDonation.ts`): sealed, a photo,
1–100 items, weight 0.1–100 kg, printed best-before not passed (India's
calendar), pickup within 7 days and before best-before, at most 5 live per
household (429 `too_many_live`). The listing shows the donor's **first name
only**, "From a home", "Best before …", "items left"; no business link. The
donor confirms the NGO's code on Pickups ("Pickups of your donations"). A
collected pickup's `quantityKg` is the donor's weight × share taken.

**Post form, units, quick times (2026-12-01):** `/post` first asks
"Donate to NGOs" or "Sell at a discount" (sale locked without FSSAI), then
opens that form (`/post?kind=donation|sale`, different title, button and
sections; price only on the sale form). Units in ONE place,
`server/src/config/units.ts` (mirrored `web/src/lib/units.ts`,
`tests/unit-lists.test.ts`): `plate`, `piece`, `g`, `kg`, `ml`, `l`; weight
and volume need `portionSize` (g/ml whole 10–10000, kg/L one decimal
0.1–50). A listing is `quantity` portions; the **price is per portion**;
reserving stays whole portions (atomic `$inc` unchanged). Old listings keep
`servings` / `items`. Claims copy `unit` + `portionSize`. Impact:
`kgForPortions` (weight exact, 1 L = 1 kg, plate/serving `KG_PER_MEAL`,
piece `KG_PER_PIECE` 0.1, a rough working figure). Display everywhere
through `useAmount` / `usePer` / `useLeftLabel` (`components/market.tsx`):
"20 plates", "6 × 500 g", "₹40 / 500 g". Times: `components/TimeChoice.tsx`,
one-tap choices ("30 min ago", "In 4 hours", "Tonight 11 PM", "Until it
stops being safe") or day + hour (1–12) + minutes (5-minute steps) + AM/PM;
never a 24-hour field. The form re-checks as it changes after the first
attempt, so fixed fields lose their errors at once.

**Pickup history (2026-12-01):** Pickups shows in full only what needs
action (`needsAction`: waiting to be picked up, or picked up and not yet
rated by the collector) plus anything changed on the screen just now; the
rest is a compact **History** list. Every pickup opens `/orders/:id`
(`ClaimPage`): the same card with its actions, then the full record (order
number = last 8 of the id, type, who, quantity, total, saved, reserved /
pick-up-by / picked-up / refused / cancelled times, address). Server:
`GET /v1/claims/:id`, `findFor` scoped inside the repository (anyone else:
404), the business never gets the code (`forOwner`), `no-store`.

**Refusing at pickup + ratings (2026-12-01):** on Pickups the claimant can
"Refuse it" at the counter (`POST /v1/claims/:id/refuse`, accepted claims
only, their own, ONE guarded `transition` to status `refused` with
`refusal: {reason, note}`). Reasons in `server/src/config/quality.ts`
(mirrored in `web/src/lib/quality.ts`, `tests/quality-lists.test.ts`);
"other" needs a note. Refused stock is **never given back**. A safety reason
(`SAFETY_REASONS`: smells off, looks spoiled, unsafe packing) also takes the
listing down via `withdrawListing` (other open pickups cancelled, their
claimants told). The business gets an order notification with the reason.
After collecting, the claimant rates 1–5 stars + optional words, once
(`POST /v1/claims/:id/review`, `claims.review`: guarded on `collected`,
claimant, `review: null`). A business's rating (`ratingFor`, `$avg` in the
database) shows on its listings and its page with the 5 newest reviews,
**first name only** (`utils/reviews.ts`); deleting an account removes their
review words, the stars stay. Households are not rated publicly.

**Recipe ideas (2026-12-01):** `/recipes` (Account shortcut for everyone,
card on the buyer/NGO home). A person lists what is left (cooked leftovers,
vegetables, fruit, dairy, groceries; name, type, amount, use-by; 1–15 items,
10 quick picks), a diet (any/veg/jain) and how many people; the server asks
**Google Gemini** (`services/recipes/gemini.ts`, official SDK `@google/genai`,
`GEMINI_API_KEY`, `RECIPE_MODEL` default `gemini-3.8-flash`, JSON answer via
`responseJsonSchema`; anything but finish `STOP` is a generic error) or
**Claude** (`services/recipes/claude.ts`, `ANTHROPIC_API_KEY`, default
`claude-opus-5-5`, effort `low`, structured outputs, `fallbacks: "default"`).
`recipeConfig()` in `config/env.ts` picks: Gemini if its key is set, else
Claude; `RECIPE_PROVIDER` decides when both are. Same prompt, same answer
shape, checked by `cleanAnswer`. **Off until a key is set** (503
`recipes_off`; the page says "coming soon").
Limits per Indian day, counted BEFORE the call by one guarded update each
(`repos.usage.take`, unique (key, day)): `RECIPES_PER_DAY` per person (3,
429 `daily_limit`) and `RECIPES_PER_DAY_TOTAL` for everyone (15, 503
`busy_today`); a failed answer is given back to both. Items past their date
are flagged in the app and never used in a recipe (prompt rule). Test mode
sends nothing and shows a translated sample. Rules mirrored in
`web/src/lib/recipes.ts` (`tests/recipe-lists.test.ts`). The legacy
`/v1/ai/ask` (OpenAI, Expo app) is separate and unchanged.

**Food alerts (2026-11-25):** Web Push for buyers and NGOs
(`get_food_alerts`), turned on per device in the profile
(`components/FoodAlerts.tsx`, `services/api/push.ts`). A device stores its
endpoint, keys, settings and a point rounded to about 1 km. When food is
posted (`onPosted`, after the poster has their answer) the server alerts
devices within their own radius whose owner may take that food (the claim
rules), never the poster, at most one alert per device per 10 minutes (ONE
guarded update, `claimSendSlot`). It sends only to real push services
(`isPushEndpoint`: our server makes the request, so anything else is SSRF)
and forgets a device when its push service answers 404/410. The service
worker part is `web/public/push-sw.js` (imported by Workbox); a tap opens
only our own pages. Needs `VAPID_*` on the server (`server/README.md`);
without them alerts are off. iPhone: only in the app added to the Home
Screen (iOS 16.4+).
The card never claims "On" for a device that cannot hear (2026-11-26): a
subscription made with other server keys, or one the server no longer has,
shows "Turn on again" (`renew`). "Send a test alert" tests only this device
and shows what the push service answered (`sent`/`gone`/`refused`/
`device_unknown`). At startup the server checks the VAPID public key belongs
to the private key (`vapidPairMatches`); if not, it logs it and runs with
alerts off rather than sending messages every push service refuses.

## How to work with us

- Reply in English. Short, direct, honest. If we are wrong, say so and why.
- **One step at a time.** Do it, prove it works, report, then STOP and wait
  for "done". Never dump a ten-step sequence.
- Never say something is finished unless it is wired up end to end.
- Do not guess API shapes, pricing or library behaviour. Look it up or say
  you are unsure.
- `main` is always green and is production (it deploys on merge).
- Each step gets its own pull request, opened by Claude. The user tries the
  step on staging (https://staging.annapurna.my.id; before staging existed,
  the PR's test-mode preview); they say "merge", and Claude merges once every
  check is green (agreed 2026-11-23, staging 2026-11-25).

## Rules — each one exists because breaking it caused a real bug

1. No screen hard-codes a colour or pixel value. Use `useTheme()` and
   `src/constants/theme.ts`.
2. Screens never call `fetch`. They call `services/api/*`, which routes on
   `ENV.DEMO_MODE` to the real endpoint or a mock.
3. Freshness is computed from `expiryDate` on read, never stored.
4. Distance is computed per request, never stored. Backend: `$geoNear`.
   Demo: haversine in `src/utils/geo.ts`.
5. One config-driven screen per concern, not one per role (`ROLE_NAV`,
   `ROLE_ACCENTS`, `DISCOVER_CONFIG`, `EXTRA_FIELD`).
6. Every read is scoped to the signed-in user **inside the repository**, not
   in a route. Guessing an id must never return someone else's data.
7. Unexpected errors never reach the client. Log in full, return generic.
8. Records use `id`, never `_id`. Dates are ISO strings. Enforced by mappers.
9. Loading, failed and empty are three different states.
10. Nothing secret in `EXPO_PUBLIC_*` — it ships inside the APK.
    The app calls our backend; the backend calls third parties.
11. Base64 images never go in the database. Upload via `POST /v1/media/upload`,
    store the URL. `assertNotDataUri()` guards every `imageUrl` route.
12. Hiding a button is not access control. Every permission is checked on
    the server.
13. No screen hard-codes user-facing text. Every string comes from the
    translation files, in every launch language. Many users read neither
    English nor Hindi (`docs/SPEC.md` §10). Server emails too
    (`services/email/templates.ts`, guarded by `tests/email.test.ts`).
14. Nothing reveals whether an email address has an account. Sign-up,
    resend-code, forgot-password and verify-email answer identically either
    way; login compares a bcrypt hash even for unknown addresses.
15. Codes and refresh tokens are stored only as hashes (codes: HMAC with a
    server secret). The refresh token lives only in the httpOnly cookie —
    never in a response body, never in browser storage.

## Concurrency — do not "improve" this

- Booking is ONE atomic conditional update (`listings.reserve`): filter on
  `status: 'active'`, `remainingQuantity >= qty`, `availableUntil > now`,
  then `$inc`. Never `findById` + check + `save` (lost update).
- Giving stock back: win the claim's own guarded status change first
  (`claims.transition`), then `listings.release`. Release only reopens a
  `reserved` listing, never a collected or expired one.
- One open claim per person per listing: partial unique index on the
  internal `open` flag (equality only — `$in` in a partial filter is not
  guaranteed on Cosmos). Duplicate → 409.
- Decrement first, then create the claim; if that fails, release in `catch`.
- **No transactions.** Cosmos limits them to one unsharded collection, 5 s.
- Pending claims expire (`expiresAt`); a sweeper cancels them and releases
  stock. **Never a TTL index** — the stock would never come back.
- Checking an emailed code is ONE guarded update that counts the attempt
  first (`attempts < 5`, unused, unexpired), then a second guarded update
  consumes it. Parallel guesses never get more than 5 comparisons.
- Refresh-token rotation is compare-and-swap on the stored hash. An old
  token replayed more than 30 s after its rotation revokes that session.
- An unverified account may be overwritten by a new sign-up, a verified one
  never: the guard is in the same update (`replaceUnverified`,
  `verifyViaGoogle`), not a read before it.

## Azure gotchas

1. `$geoNear` on vCore needs an explicit `key: 'location'`.
2. Create indexes **before** importing data (`import-seed.ts` does this,
   reading the list from `models.ts`).
3. Cosmos transactions are limited — see above.
4. Must stay under **₹4,000/month** in total after credits run out. Free tier where it is good enough; never compromise safety, security or reliability to save money.

## The silent killer

`location.coordinates` is **[longitude, latitude]**. Backwards → `$geoNear`
returns nothing, with no error. Converted in exactly two places:
`toGeoPoint`/`fromGeoPoint` in `src/db/mongo/index.ts`, and the seed
generator. Never a third.

## Verifying

- Server: `npm run typecheck && npm test`. The Mongoose adapter is covered
  by schema validation of the seed (`tests/seed.test.ts`) and, against a
  real cluster, by `npm run db:check` and `npm run test:mongo` (database
  `resqfood_test`; covers `repositories.test.ts` and `accounts.test.ts`).
  The cloud sandbox cannot reach the database; those two run on a developer
  machine.
- Sign-up locally: with `EMAIL_PROVIDER=log` (the default in development)
  the codes are printed in the server's terminal.
- Web: `npm run build && npm run preview`, then `node scripts/verify-phone.cjs`
  and actually look at the screenshots (390×844, light AND dark, English AND
  Hindi). Test offline in a browser context with no DevTools session
  attached: an attached session stops Playwright's offline switch from
  reaching the page, so "works offline" passes without ever being offline.
- Prove things: measure contrast, temporarily `throw` in a mock to see the
  error state, prove a radius filter excludes (count at 8 km vs 14 km).
- Mutation-check new tests: break the guard, confirm a test fails, revert.

## Already fixed — do not reintroduce

| Bug | Fix |
|---|---|
| Production would have run on `resqfood`, whose demo accounts have a published password | Production must set `MONGODB_DB` and may not use a demo database; `seed:import` refuses non-demo databases (`tests/database.test.ts`) |
| Mongoose built indexes in the background and swallowed failures, so a missing unique index went unnoticed | `autoIndex: false`; `ensureIndexes()` at startup, which fails loudly |
| `npm start` ran `dist/index.js` but the build wrote `dist/src/index.js`: the server could not start in production | `tsconfig.build.json` (src only); `tests/scripts.test.ts` builds from clean and starts it |
| Every route parsed bodies up to 6 MB | 100 KB everywhere, 6 MB only on `/v1/media` (`app.ts`) |
| Bad JSON / oversized bodies answered 500 and were logged as crashes | body-parser errors mapped to 400 / 413 in `errorHandler.ts` |
| Behind Azure every visitor shares one IP, so one person's wrong passwords lock out everyone | `TRUST_PROXY=1` on App Service (exactly 1: more lets anyone forge an IP) |
| `npm audit`: zod < 4.6.6 can exhaust memory validating huge collections | Not exposed: no `z.array`/`z.set`/`z.record` in the server. **Upgrade to zod 4 before adding any** (phase 2 listings) |
| `npm audit`: body-parser, mongoose, qs | Updated: body-parser 1.20.9, mongoose 8.24.8 (pinned; 8.24.7+ has the fix), qs 6.16.2 |
| `npm audit`: 4 moderate in workbox-build → glob/minimatch | Build-time only, fixed file patterns. The suggested "fix" downgrades vite-plugin-pwa a major. Revisit when it updates |
| Skeleton spun forever on failed load | `loading: (loading \|\| !ready) && !error` in `useInventory`/`useMarketplace` |
| Primary button at 2.28:1 contrast | `green700`, not `green500` |
| Badge at 3.3:1 | dedicated `badge` / `textOnBadge` tokens |
| Recipe matcher picked the fresher ingredient | sort by `daysUntil` ascending |
| `"1 plates"` | `unitSingular()` / `quantityLabel()` in `src/utils/units.ts` |
| Mongoose `InferSchemaType` → 4-min typecheck | `Model<Record<string, unknown>>` + explicit mappers. Do not add generics back |
| Rate limiter tripped the test suite | `AppOptions.authRateLimit` |
| `tsx watch` crashed on model recompile | `compile()` reuses `mongoose.models[name]` |
| Photos saved as base64 | upload first via `mediaApi.toStorableUrl` |
| The database cluster was created at M30 with zone-redundant high availability: ≈ ₹700/day, ~₹20,000/month (Nov 2026), and a cluster at M30+ can never scale back below M30 | Production moved (2026-11-28) to `annapurna-db2`, **Free tier**, no HA, with `server/scripts/copy-database.mjs` (indexes first, counts checked); the M30 was deleted. Never create a cluster above the tier you need. Keep a ₹4,000 budget alert in Cost Management |

## Open decisions

See `docs/PLAN.md` §11 (frontend stack, fate of the Expo app, maps and SMS
providers). Carried over from the legacy step 1:

- `Claim.pickupAddress` has no source yet — listings carry only `area`.
- The app reads `listing.quantity` as "what's left"; it must switch to
  `remainingQuantity` when the live listings API lands.
- `src/app/settings/privacy.tsx` claims phone numbers are shared only after
  confirmation. Not true until the claims lifecycle is built.
