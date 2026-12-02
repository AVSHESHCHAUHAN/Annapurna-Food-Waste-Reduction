# Annapurna — backend

Express + TypeScript + MongoDB. The app calls this; this calls OpenAI, Mongo
and the SMS gateway. That one hop is the whole point: **no key that can spend
money or read data ever goes inside the app**, because an APK can be unzipped
and its strings read.

---

## Run it

```bash
npm install
cp .env.example .env
npm run dev
```

It starts on `http://localhost:4000` with **no configuration at all** — with
no `MONGODB_URI` it uses an in-memory store so you can see it working before
signing up for anything. It says so loudly, and it refuses to do that in
production.

Check it:

```bash
curl http://localhost:4000/health
```

---

## Point the app at it

In the **app's** `.env` (not this one):

```
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.5:4000
EXPO_PUBLIC_DEMO_MODE=false
```

Use your computer's IP on the network — **not `localhost`**. A phone's
`localhost` is the phone. Find it with `ipconfig` on Windows.

---

## Connect the database (Azure DocumentDB)

Put the connection string in `.env` as `MONGODB_URI` (see `.env.example`), then:

```bash
npm run seed:generate    # writes seed/*.json — listings expire 3–6 h after this
npm run seed:import      # creates indexes, then loads the seed into MONGODB_URI
npm run db:check         # read-only: connection, indexes, login read-back, 11 vs 25 km
npm run test:mongo       # booking/claim tests against the real server, in "resqfood_test"
```

`MONGODB_DB` picks the database (default `resqfood`); Azure's connection
string has no database name in it. `resqfood` holds the demo data and is for
development only: production uses `annapurna`, refuses the demo databases,
and `seed:import` refuses to load demo data anywhere else. The server creates
any missing collections and indexes when it starts, and will not start if one
cannot be made. On Azure, retryable writes are switched off
automatically.

`seed:import` creates every index **before** it imports any data (Cosmos only
allows a unique index on an empty collection). The index list is read from
the schemas in `models.ts`, so it cannot drift. That includes the `2dsphere`
one on `listings.location` that makes "within 11 km, nearest first" a
database query rather than loading every listing and measuring them in Node,
and the partial unique index that allows one open claim per person per
listing.

It replaces the seeded documents by `_id` rather than dropping collections, so
re-running it is safe and anything you added while testing survives.

Prefer the Mongo tooling? The files are Extended JSON, so:

```bash
mongoimport --uri "$MONGODB_URI" --collection users --file seed/users.json --jsonArray
```

### What you get

| Collection | Rows | What is in it |
|---|---|---|
| `users` | 6 | Three demo accounts plus three businesses that own listings |
| `fooditems` | 12 | One household's kitchen, spread across fresh / expiring / expired |
| `activities` | 17 | Three weeks of history, so the impact charts have something to draw |
| `listings` | 7 | Real areas around Faridabad, with GeoJSON points |
| `claims` | 2 | One pending, one confirmed, so the tracker shows both |

Every account's password is **`demo1234`**:

| Email | Role |
|---|---|
| `consumer@demo.com` | Household |
| `business@demo.com` | Sharma Restaurant |
| `ngo@demo.com` | NGO |

Dates are generated relative to **the moment you run the generator**, so
nothing arrives already expired. If the data has been sitting for a week,
re-run `seed:generate` before importing.

> **One thing that silently breaks geo queries:** `location.coordinates` is
> `[longitude, latitude]` — the reverse of how everyone says it. Get it
> backwards and `$geoNear` returns nothing, with no error. The seed files and
> the API boundary both handle this in one place each; keep it that way.

---

## Where the AI bits live

### Recipe ideas (the web app: Gemini or Claude)

| What | Where |
|---|---|
| **The prompt** | `src/services/recipes/prompt.ts` (and the answer's fixed shape, `ANSWER_SCHEMA`) |
| **The call** | `src/services/recipes/gemini.ts` (Google Gemini, `@google/genai`, JSON schema answer) or `src/services/recipes/claude.ts` (Claude, effort `low`, structured outputs, fallback on a refusal) |
| **Limits** | `src/services/recipes/index.ts`, counted in the `usages` collection by one guarded update, per Indian day |
| **The route** | `GET /v1/recipes/status`, `POST /v1/recipes` (`get_recipes`: buyers, NGOs, businesses) |
| **Settings** | `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` (secret; neither = feature off), `RECIPE_PROVIDER` (`gemini`/`anthropic`, only needed with both keys), `RECIPE_MODEL` (default `gemini-3.8-flash` or `claude-opus-5-5`), `RECIPES_PER_DAY` (3), `RECIPES_PER_DAY_TOTAL` (15) |

The app sends only the list (item name, type, amount, use-by date), the diet,
how many people and the language. Nothing about the account. A failed answer
is given back to both limits. Logs carry token counts only, never the list.

### The legacy Expo app's assistant (OpenAI)

| What | Where | Why there |
|---|---|---|
| **The prompt** | `src/services/ai/prompt.ts` | Edit and restart — no app release needed. A prompt shipped in an APK can be read and rewritten by anyone. |
| **The API key** | `.env` → `AI_API_KEY` | Read only in `src/services/ai/openai.ts`. Never sent to the app, never logged. |
| **The model** | `.env` → `AI_MODEL` | Defaults to `gpt-4o-mini` — cheap and fast enough for short kitchen answers. |
| **The route** | `src/routes/ai.ts` | `POST /v1/ai/ask`. Rate limited **per account**, not per IP, so a hostel on one wifi does not share a budget. |

The app sends only `{ question, inventory: [{name, category, expiryDate}] }`.
No prices, no notes, no photos, no account details.

Recipe matching deliberately stays **on the device**: it is deterministic and
instant there, and sending the inventory over the network to get the same
answer back would be slower and less private for no gain.

---

## Where photos go — NOT in the database

The picker in the app produces a `data:image/jpeg;base64,...` string. Storing
that string on the item is the obvious move and it is a trap:

| | |
|---|---|
| One photo as base64 | ~160 KB |
| `GET /inventory` with 50 items | **~7.8 MB on every app open** |
| Atlas free tier (512 MB) | full at roughly **3,000 photos** |
| MongoDB hard limit | 16 MB per document |

On Indian mobile data that is a broken app. So:

1. The app posts the image to **`POST /v1/media/upload`**
2. That uploads to Cloudinary and returns `{ url }`
3. Only the **URL** — about a hundred bytes — is saved on the item

The inventory routes **refuse** a `data:` URI in `imageUrl` with a 400 that
names the upload route. Without that guard an older build quietly writes
160 KB into a document and nobody notices until the bill arrives.

Cloudinary also resizes on the way in and serves `f_auto,q_auto,w_800` from a
CDN near the user — none of which an Express server streaming base64 out of
Mongo can do.

Set `CLOUDINARY_*` in `.env`. Until you do, uploads return a clear 503 rather
than silently falling back to storing base64.

> Demo mode is different on purpose: there is nowhere to upload to, so the
> data URI stays on the phone in local storage. The whole demo lives on the
> device.

---

## Deploy (Azure App Service)

`.github/workflows/deploy-server.yml` deploys on every push to `main` that
touches `server/`, and from the Actions tab ("Run workflow"):

1. `npm ci`, `npm run typecheck`, `npm test` — nothing that fails is deployed
2. `npm run build` (writes `dist/index.js`), `npm prune --omit=dev`
3. signs in to Azure with OpenID Connect (no stored password) and deploys
   `dist/` + production `node_modules/`
4. waits until `/health` reports `"store":"mongo"` on the live server

It stays idle until the repository variable `AZURE_WEBAPP_NAME` is set.
App Service settings (Configuration > Environment variables):

| Setting | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | secret — the database connection string |
| `MONGODB_DB` | `annapurna` (starts empty; production refuses `resqfood`, which holds demo accounts) |
| `JWT_SECRET` | secret — 48 random bytes |
| `CORS_ORIGINS` | `https://app.annapurna.my.id` |
| `EMAIL_PROVIDER` | `acs` |
| `ACS_CONNECTION_STRING` | secret — Communication Services > Keys |
| `EMAIL_SENDER` | `DoNotReply@annapurna.my.id` |
| `TRUST_PROXY` | `1` |
| `DOCUMENTS_PROVIDER` | `azure` (production refuses anything else) |
| `DOCUMENTS_ACCOUNT_URL` | `https://annapurnadocs.blob.core.windows.net` (no key: managed identity) |
| `ADMIN_EMAILS` | Comma-separated; these accounts become admins once they have proved their email |
| `VAPID_PUBLIC_KEY` | Food alerts: the public half of `npx web-push generate-vapid-keys` (browsers get it) |
| `VAPID_PRIVATE_KEY` | secret — the private half of that same pair |
| `VAPID_SUBJECT` | `https://app.annapurna.my.id` (the default), or `mailto:` an address push services may contact |
| `GEMINI_API_KEY` | secret — recipe ideas with Google Gemini (key from Google AI Studio) |
| `ANTHROPIC_API_KEY` | secret — recipe ideas with Claude instead. With neither key they are off (`/v1/recipes` answers 503 `recipes_off`) |
| `RECIPE_PROVIDER` | optional — `gemini` or `anthropic`, only when both keys are set (default Gemini) |
| `RECIPE_MODEL` | optional — default `gemini-3.8-flash` (Gemini) or `claude-opus-5-5` (Claude) |
| `RECIPES_PER_DAY` / `RECIPES_PER_DAY_TOTAL` | optional — per person (3) and for everyone together (15), per Indian day |

Without the two VAPID keys the server runs with food alerts off (`/v1/push/key`
answers 503 `push_off`; the app says alerts are not switched on yet).
Generate the pair on your own computer and paste it straight into these
settings. Changing the keys later silences every phone until its owner turns
alerts on again from the profile, so keep the pair in a password manager.

Startup command: `pm2 start dist/index.js --no-daemon` (Microsoft's
recommendation for Node on App Service). Production refuses to start
without the database, the JWT secret, `CORS_ORIGINS` or Azure email.

## Roles and permissions

`buyer`, `business`, `ngo`; admin is the `isAdmin` flag. What each may do is
one table in `src/config/permissions.ts` (post a donation or a sale, claim a
donation, buy, review accounts), enforced by `requirePermission(action)`.

The first admin (and any after) is made from your machine, against the real
database — there is no route for it:

```bash
npm run admin:grant -- someone@example.com
npm run admin:grant -- someone@example.com --revoke
```

The account must exist and have verified its email.

## What is built

| Route | Status |
|---|---|
| `POST /v1/auth/register` `verify-email` `resend-code` `login` `google` | Done — sign-up needs the emailed code |
| `POST /v1/auth/forgot-password` `reset-password` | Done — real code, signs out every device |
| `POST /v1/auth/refresh` `logout` `logout-all` | Done — 15-min access token, 30-day rotating httpOnly cookie |
| `GET` `PATCH /v1/auth/me` | Done |
| `GET` `POST /v1/inventory`, `GET` `PATCH` `DELETE /v1/inventory/:id` | Done |
| `GET /v1/inventory/activity` | Done |
| `POST /v1/ai/ask` | Done |
| `POST /v1/media/upload` | Done |
| Emails (codes) | Done — Azure Communication Services in production, printed to the terminal in development |
| `GET /health` | Done — says which store is in use (`mongo` / `memory`); the deploy checks it |
| `POST /v1/verification/document`, `POST /v1/verification` | Done — FSSAI number / NGO Darpan ID + document (PDF/JPG/PNG ≤ 3 MB, checked by content), private storage |
| `/v1/admin/verifications` (list, document, approve, reject) | Done — admins only; decision emails EN/HI |
| `GET/POST /v1/listings`, `/mine`, `/:id`, `/:id/cancel` | Done — nearby 3–14 km nearest first; food rules checked on the server |
| `POST /v1/claims`, `GET /mine` `/incoming`, `POST /:id/collect` `/:id/cancel` | Done — atomic reserve, accepted at once with a 4-digit code; stock given back on cancel |
| `POST /v1/media/photo`, `GET /v1/media/photos/:name` | Done — food photos in the private `listing-photos` container, served with a 1-year cache |
| `GET /v1/push/key`, `GET` `POST` `DELETE /v1/push/subscriptions`, `POST /v1/push/test` | Done — food alerts (Web Push) for buyers and NGOs: up to 5 devices each, within each device's own radius, at most one alert per device per 10 minutes, sent only to real push services |
| `/v1/scan/receipt`, `/v1/scan/photo` | Next — needs a vision provider |
| Phone OTP | Next |

---

## Tests

```bash
npm test
```

All against the in-memory store, with no network:

- `api.test.ts`: the real routes. Auth, ownership, the activity log, status
  codes, error bodies, that the rate limiter fires, and that nobody can
  verify themselves or make themselves admin. Body limits, and visitor IPs
  behind Azure's proxy.
- `accounts.test.ts`: codes, sessions, password reset, refresh rotation.
- `permissions.test.ts`: every cell of the permission table.
- `email.test.ts`, `email-azure.test.ts`: every email in every launch
  language; the Azure sender against a fake client; which sender may run
  where, and that the startup summary never prints a secret.
- `scripts.test.ts`: `admin:grant`, and the production build started from
  clean exactly as Azure starts it.
- `repositories.test.ts`: the listing and claim rules at the storage seam.
  Exactly one winner when people race for the last plates, stock given back
  once however many times cancel is tapped, one open claim per person, scoped
  reads, and a radius that excludes rather than re-sorts.
- `seed.test.ts`: every seed document validated against the real Mongoose
  schemas (no database needed), plus the `[lng, lat]` order and stock
  arithmetic.

**What they do not prove:** that the Mongoose adapter behaves identically.
That needs a real MongoDB. The in-memory store clones everything in and out
precisely so a test cannot pass by mutating a shared object in a way Mongo
would never allow. `npm run test:mongo` runs the storage tests against the real database.

---

## Architecture

```
src/
  config/env.ts        typed config; missing secrets fail at boot, not at 2am
  app.ts               builds the Express app around a set of repositories
  index.ts             picks Mongo or memory, starts, shuts down cleanly

  db/
    repositories.ts    what the services need from storage, and nothing more
    mongo/models.ts    schemas + indexes, including 2dsphere
    mongo/index.ts     the Mongoose implementation
    memory/index.ts    the in-memory one — zero-setup dev, and testable

  middleware/
    auth.ts            verifies the token, re-reads the user every request
    errorHandler.ts    turns anything thrown into {message, field}

  routes/              auth, inventory, ai, media
  services/            auth, google, ai, media
```

Two rules this codebase keeps:

1. **Every read is scoped to the signed-in user inside the repository**, not
   in a route. There is no path where guessing an id returns someone else's
   food — the tests check this from both directions.

2. **An unexpected error never reaches the client.** Driver and database
   errors quote connection strings and document contents; they are logged in
   full and replaced with something generic on the way out.
