# CLAUDE.md — Annapurna

Food-waste reduction platform for India. **Mobile app first** (Android, then
iOS); the same Expo code also exports a web build, used as a demo link and
later for business/admin desk work. The web build is not the product.

| Role (`accountType`) | Does |
|---|---|
| Household (`consumer`) | Scans groceries, expiry alerts, AI recipes, buys cheap surplus nearby |
| Business (`business`) | Lists surplus food cheap or donates it. Must be verified to list |
| NGO (`ngo`) | Claims donated food for distribution |

Listings are visible within 11 km, nearest first. The goal is a real app, not
a demo: a button that shows fake data is worse than no button.

## Name

The product is **Annapurna** everywhere a person can see it. The code folders,
package names, Expo slug/scheme, bundle id, storage keys and the database name
still say `resqfood` — renaming those would log users out, orphan demo data
and break deep links, so they stay until there is a reason to migrate.

## Layout

```
resqfood/          the app — Expo SDK 57, React Native 0.86, Expo Router, zustand
resqfood-server/   the API — Node 22, Express 4, TypeScript, Mongoose 8, zod
```

Database: **Azure DocumentDB (Cosmos DB for MongoDB vCore)**, free tier.
API hosting: Azure App Service (Linux, Node 22). Photos: Azure Blob Storage.
SMS/OTP: MSG91. Push: Expo push.

## Commands

```bash
# Server — both must pass before any commit
cd resqfood-server && npm run typecheck && npm test

# App
cd resqfood && npm run typecheck
npm run web:preview      # builds web into ./dist and serves it on :8900
npx expo start           # phone, via Expo Go
```

`EXPO_PUBLIC_DEMO_MODE=true` runs the app entirely on-device with mock data.
The server with no `MONGODB_URI` uses an in-memory store (refused in production).

## How to work with us

- Reply in English. Short, direct, honest. If we are wrong, say so and why.
- **One step at a time.** Do it, prove it works, report, then STOP and wait
  for "done". Never dump a ten-step sequence.
- Never say something is finished unless it is wired up end to end.
- Do not guess API shapes, pricing or library behaviour. Look it up or say
  you are unsure.
- `main` is always green. Each step goes on its own branch.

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

## Azure gotchas

1. `$geoNear` on vCore needs an explicit `key: 'location'`.
2. Create indexes **before** importing data (`import-seed.ts` does this,
   reading the list from `models.ts`).
3. Cosmos transactions are limited — see above.
4. Must stay affordable after credits run out. Free tier first.

## The silent killer

`location.coordinates` is **[longitude, latitude]**. Backwards → `$geoNear`
returns nothing, with no error. Converted in exactly two places:
`toGeoPoint`/`fromGeoPoint` in `src/db/mongo/index.ts`, and the seed
generator. Never a third.

## Verifying

- Server: `npm run typecheck && npm test`. The Mongoose adapter is covered
  by schema validation of the seed (`tests/seed.test.ts`) and, against a
  real cluster, by `npm run db:check` and `npm run test:mongo` (database
  `resqfood_test`). The cloud sandbox cannot reach the database; those two
  run on a developer machine.
- App: `npm run web:preview`, then screenshot at 390×844 in light AND dark
  and actually look at the images.
- Prove things: measure contrast, temporarily `throw` in a mock to see the
  error state, prove a radius filter excludes (count at 11 km vs 25 km).
- Mutation-check new tests: break the guard, confirm a test fails, revert.

## Already fixed — do not reintroduce

| Bug | Fix |
|---|---|
| Skeleton spun forever on failed load | `loading: (loading \|\| !ready) && !error` in `useInventory`/`useMarketplace` |
| Primary button at 2.28:1 contrast | `green700`, not `green500` |
| Badge at 3.3:1 | dedicated `badge` / `textOnBadge` tokens |
| Recipe matcher picked the fresher ingredient | sort by `daysUntil` ascending |
| `"1 plates"` | `unitSingular()` / `quantityLabel()` in `src/utils/units.ts` |
| Mongoose `InferSchemaType` → 4-min typecheck | `Model<Record<string, unknown>>` + explicit mappers. Do not add generics back |
| Rate limiter tripped the test suite | `AppOptions.authRateLimit` |
| `tsx watch` crashed on model recompile | `compile()` reuses `mongoose.models[name]` |
| Photos saved as base64 | upload first via `mediaApi.toStorableUrl` |
| AI error left the chat spinning + red error screen | `send()` in `app/ai/index.tsx` catches and shows the server's message |
| Every live barcode scan said "not found" | `scannerApi` calls Open Food Facts directly; there is no `/products` route |
| Scanned food saved with a guessed 1-week expiry | scanned items need the printed date picked before saving (`expiryConfirmed`) |

## Open decisions

- `Claim.pickupAddress` has no source yet — listings carry only `area`.
- "Left" always means `remainingQuantity`; `quantity` is what was listed.
- The viewer's location and every new listing's location are still
  `DEMO_USER_LOCATION` (Ballabgarh). Real device location needs
  `expo-location` — a new dependency, ask first.
- Ordering (`POST`/`PATCH /claims`) is not live: the live app says so.
  `privacy.tsx` and the listing form ("exact address is only shared once you
  confirm a request") describe the ordering milestone — true only after it.
- The web build caches env values: `web:build`/`web:preview` use `--clear`.
- `seed/*.json` is generated (`npm run seed:generate`, and before `npm test`),
  never committed.
