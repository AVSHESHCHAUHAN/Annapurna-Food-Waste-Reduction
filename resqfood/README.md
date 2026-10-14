# Annapurna

**Save Food. Save Money. Save the Future.**

A food-waste reduction app — smart inventory, expiry tracking, AI food
suggestions, and a marketplace for redistributing surplus food.

Built with Expo + React Native + TypeScript. **One codebase runs on Android,
iOS and the web** — there is no separate website to build and no conversion
step later.

---

## Run it

```bash
npm install
npx expo start
```

Then pick where to run it:

| Where | How |
|---|---|
| **Your browser** (fastest for reviewing) | press `w` in the terminal |
| **Your Android phone** | install **Expo Go** from the Play Store, scan the QR code |
| **iPhone** | install **Expo Go** from the App Store, scan the QR code |

Phone and laptop must be on the same Wi-Fi.

---

## Build status — v1.1, three apps in one

Built in phases so each piece could be reviewed before the next one started.
All eight are done. v1.1 then split the three account types into genuinely
different apps and made barcode scanning real, after testing on an actual
phone showed that one shared interface served none of the three well.

| # | Phase | Status |
|---|---|---|
| 1 | Project scaffold, design system, splash, onboarding | **Done** |
| 2 | Auth screens + bottom tab navigation | **Done** |
| 3 | Home dashboard, inventory, food cards | **Done** |
| 4 | Scanner + add-food flows | **Done** |
| 5 | Annapurna AI assistant + recipe generator | **Done** |
| 6 | Marketplace + donation system | **Done** |
| 7 | Analytics, profile, settings | **Done** |
| 8 | Empty/loading/error states, demo mode, polish | **Done** |

### What works right now

**Phase 1**
- Animated splash screen (respects the OS "reduce motion" setting)
- Three-screen onboarding with swipe, progress dots and skip
- Onboarding completion is remembered — the second launch goes straight past it
- Full light **and** dark theme, following the system setting
- Design tokens: colour, spacing, radius, type scale, elevation

**Phase 2**
- Sign in, with per-field and form-level error handling
- Registration with account type (Personal / Business / NGO), live validation
  and a password strength meter
- Forgot password, which deliberately does not reveal whether an account exists
- Google sign-in wired through the same code path as the real one will use
- Session is saved and restored — reopening the app keeps you signed in
- Bottom tab bar with a raised centre Scan action
- Signed-in screens are gated: no session means a redirect to sign in
- Profile screen is **live** — your real account details, a working theme
  switcher and a working sign out

**Phase 3**
- Home dashboard driven by your real inventory: greeting, an expiry alert
  listing what actually needs using, kitchen counts and impact figures
- Inventory screen with working search, status filters (use soon / past date
  / fresh / used) and category filters, sorted with the most urgent first
- Food cards showing category, quantity, days left and a status that is
  carried by an icon and a word, not colour alone
- Item detail: full record, storage guidance, mark as used, put back, remove
- Add food manually — category, quantity, unit, dates with one-tap presets,
  storage location, price and notes, all validated
- Skeleton loaders while data loads; a distinct empty state for an empty
  kitchen versus a filter that matches nothing

**Phase 4**
- Add-food hub with all four routes in: barcode, receipt, photo, by hand
- Full-screen barcode scanner with a viewfinder, live detection, product
  lookup, and a clean "product not found" path that offers manual entry
- A found product hands the existing add form a prefilled draft — one form
  and one set of validation rules however the item was started
- Receipt scanning and photo recognition share one review-and-confirm flow:
  every detected row is editable, removable and tickable, and **nothing is
  saved until you tick it**
- Rows the model was unsure about arrive unticked and flagged, so a wrong
  guess has to be opted into rather than noticed and undone
- Camera permission is asked for at the moment it is needed, with the reason
  stated first — never as a burst of prompts on launch
- Where there is no camera (web, or permission refused) the screen says so
  plainly and offers manual entry instead

**Phase 5**
- **Annapurna AI** — a chat that answers from *your* inventory, not from generic
  advice. Ask what to use first, what to cook, what is expiring, what to buy
  less of, or how much you are saving
- Recipe matching ranks by **what needs using**, not by how many ingredients
  match — a recipe that rescues today's spinach beats one that uses six
  things you have plenty of
- Where a recipe accepts alternatives ("curd or milk") it reaches for
  whichever you need to use up first
- Recipe detail lists the ingredients you already have, what you are missing,
  and **"Cooked it"** ticks those items off your inventory in one tap
- "Buy less of" is worked out from what actually went past its date in your
  own kitchen, by category — and it says so when the sample is still small
- **Needs using** screen groups food by *already past / today / tomorrow /
  this week*, with Used it / Cook it / Threw it on every row
- "Threw it" is recorded honestly — it does **not** count towards food saved
- Demo inventory now survives closing the app, so anything you add is still
  there when you come back

**Phase 6**
- **Discover** — surplus from businesses nearby, sorted nearest first, with a
  distance filter that defaults to the **11 km** radius from the original brief
- Distance is worked out from real coordinates (haversine), so changing the
  radius genuinely changes the results rather than re-ordering the same cards
- **One Discover screen for all three account types.** A household sees
  discounted food, an NGO sees donations, a business sees its own listings and
  a create button — all from `constants/marketplace.ts`, not three screens
- **Listing detail** with price or "Free", collection window, pickup or
  delivery, distance, and a quantity picker capped at what is actually left
- **Reserve** (households) and **Claim** (NGOs) — the same flow, named the way
  each account type would name it
- **Businesses list food** as either a cheap sale or a donation: price, usual
  price (which drives the "% off" badge), quantity, collection window,
  fulfilment and area, all validated
- **Request tracking on both sides** — what you asked for, and what was asked
  of you. Confirm, decline, cancel, mark collected, with a three-step tracker
- A listing whose window closes drops out on its own; a declined or cancelled
  request puts the food back on offer
- Taking part of a listing leaves the rest up; taking all of it reserves it
- Marketplace data persists, so a request survives closing the app

**Phase 7**
- **A food log.** Marking something used or logging it as thrown away is now
  recorded as an event. Without this the app could never report waste — the
  row is deleted the moment you bin something, taking the evidence with it
- **Your impact** — how much of your food you actually got through, value used
  versus value binned, four weeks of used-vs-thrown, and which categories you
  throw out most
- Deleting a row you typed by mistake counts as **neither** saved nor wasted;
  only "Used it" and "Threw it" move the numbers
- **Settings that change what the app does** — the expiry warning window
  (1–7 days) rewrites every badge and count in the app, the search distance
  sets what Discover opens at, and the notification switches decide what the
  notification screen shows
- **Notifications**, worked out from what is true right now rather than stored:
  food near its date, requests waiting on you, donations within your radius.
  Sorted by urgency, not by timestamp. Only the *read* state is saved
- **Profile** rebuilt: editable name, phone and business/NGO details, and every
  menu row going to a screen that exists
- **Privacy & data** — a plain-words page on what the app holds, written from
  what the code does
- **Reset demo data** in settings puts the sample kitchen, log and listings
  back to how they started, without signing you out

**Phase 8**
- **Screens no longer lie when a load fails.** This was the real finding of
  the audit: a failed request left the list empty, and an empty list rendered
  the ordinary empty state — so the app said "Nothing urgent" about food that
  might be going off, "Item not found" about food you still had, and "Nothing
  to show yet" to someone with months of history. Six screens now show a
  failure as a failure, with a retry
- Loading states where a half-loaded screen used to assert something false —
  the AI answering as though your kitchen were bare, a recipe claiming it
  matched nothing, "—" standing in for both "loading" and "you have no history"
- **A contrast bug in dark mode**: the selected-chip count pill put near-black
  text on a white wash. The wash now matches whichever ink sits on it
- **Count badges got their own colour pair.** White on the status red is about
  3.3:1 and a badge is always small and bold, so each theme now has a
  background and an ink chosen together — about 5:1 in both
- Every hard-coded colour gone; the camera screen, which is dark whatever the
  theme, has its own tokens rather than raw hex
- A scan that reads nothing now says so instead of showing "Found 0 items"
  above an empty list and a dead button
- Accessibility: 13 missing roles and labels, and the decorative onboarding
  illustrations now skipped by screen readers instead of read aloud
- Long names, areas and notes capped so they cannot push a layout apart
- Dead code removed, including the last screen that mentioned phase numbers

**v1.1 — after the first phone test**
- **Three roles, three apps.** A household tracks a fridge, a restaurant
  moves surplus before closing, an NGO runs collections. They now get
  different tabs, different home screens and different accents — green,
  orange and blue. The stores, cards and tokens underneath are still shared;
  what changes is which screens a role sees and what they are called
- An NGO has no raised "create" button, because an NGO creates nothing. A
  restaurant has no barcode scanner, because it is not stocking a fridge
- **Barcode scanning is real**, in every mode. It queries Open Food Facts —
  free, no key — so an actual tin of Coke resolves. The old demo catalogue
  was eight invented codes that existed nowhere, which is why the scanner
  worked perfectly in the demo and failed on the first real product
- **Receipt and photo scanning removed.** They returned the same invented
  items whatever you photographed. They need a vision service whose key
  cannot live in the app, so they come back with the backend
- **Photos on food and listings** — camera or gallery, shown on cards
- **Fixed a contrast failure that had been there since phase 1**: white label
  text on the primary green measured 2.28:1, against a 4.5:1 bar. Every
  primary button in the app was washy. The accents are now measured, and all
  three roles clear the bar in both themes

### Try it

Sign in with any of the demo accounts (tap a chip on the sign-in screen to
fill it in, or type it):

| Account | Email | Password |
|---|---|---|
| Consumer | `consumer@demo.com` | `demo1234` |
| Business | `business@demo.com` | `demo1234` |
| NGO | `ngo@demo.com` | `demo1234` |

Registering a new account also works — it lives in memory for the session.

Then try: search for "milk", filter by **Past date**, open an item, mark it
used and watch the counts on Home change. Add something with the **+** button.

On the **Scan** tab, try all four routes. In a browser there is no camera, so
demo mode gives you tappable sample barcodes (including an unknown one, to
see the not-found path) and a "try it with sample results" button for the
receipt and photo flows.

Then tap **Ask AI** and try the suggested questions. Open a recipe, hit
**Cooked it**, and watch the expiry alert and impact figures on Home change —
then reload the page and confirm they stayed changed.

Open **Your impact** from the profile tab. The demo account starts with three
weeks of history so the charts have something to show — mark a few things used
or thrown and watch the figures move. Then try **Settings → warn me this far
ahead**: set it to 7 days and the counts on Home change immediately.

**The marketplace is best seen across two accounts.** As the consumer, open
**Discover**, reserve some of *Paneer butter masala with naan* (it belongs to
the business demo account), then sign out and sign in as the business: the
request is waiting under **Requests** for you to confirm. Sign in as the NGO
to see the donation side — try the **25 km** filter to pull in *Surajkund
Banquets*, which sits outside the 11 km default on purpose.

Discover is a deliberate placeholder that names the phase that fills it in.

---

## Making an installable app

Expo Go is for testing. To get a real `.apk` — its own icon, its own name,
installable and shareable — build it in the cloud with EAS:

```bash
npm install -g eas-cli
eas login            # a free Expo account
eas build -p android --profile preview
```

The `preview` profile in `eas.json` is set to `apk` on purpose. The Android
default is `.aab`, which is a Play Store upload format and **cannot be
installed on a phone directly** — that is the usual reason a first build
produces a file nobody can open.

The build runs on Expo's servers and gives you a download link when it
finishes. On the free tier it queues, so allow 20–60 minutes.

Installing it needs "Install unknown apps" allowed for whichever app opens
the file — Android asks the first time.

The `production` profile builds an `.aab` for the Play Store and turns demo
mode off, so it expects a real backend.

---

## Project structure

```
src/
  app/                  # Screens. File path = URL path (Expo Router).
    _layout.tsx           root layout — theme + safe area + navigator
    index.tsx             splash
    onboarding.tsx        3-screen intro
    auth/                 login, register, forgot-password
    (tabs)/               the signed-in app

  components/
    ui/                   design-system pieces (Button, Input, Banner,
                          Screen, SocialButton, ComingSoon, Logo)
    navigation/           the custom bottom tab bar
    food/                 food card, freshness badge
    scan/                 viewfinder, permission gate, detection review
    ai/                   chat bubble, typing indicator, recipe card
    marketplace/          listing card, claim card
    charts/               weekly bars, category bars
    onboarding/           onboarding illustrations

  services/
    api/                  client.ts (the only place that calls fetch),
                          authApi.ts, inventoryApi.ts, scannerApi.ts,
                          aiApi.ts, marketplaceApi.ts
    mock/                 demo-mode stand-ins for the backend
    storage/              secure token storage

  store/
    authStore.ts          session state (zustand)
    inventoryStore.ts     food items + the selectors every screen shares
    marketplaceStore.ts   listings, requests, and the distance selectors
    settingsStore.ts      preferences, persisted and actually read
    notificationsStore.ts which notifications have been read

  hooks/
    useInventory.ts       loads the inventory for whichever screen asks
                          first — deep links and reloads included
    useMarketplace.ts     the same contract for listings and requests
    useNotifications.ts   notifications derived from current state

  types/                  shared domain types
  utils/                  validation rules, expiry/date maths,
                          recipeMatch.ts (the recipe ranking),
                          geo.ts (haversine distance), units.ts,
                          analytics.ts (the impact figures),
                          notifications.ts (what to tell you about)

  theme/
    ThemeProvider.tsx     light/dark switching, persisted choice

  constants/
    theme.ts              all design tokens live here
    categories.ts         food categories, icons, storage locations
    recipes.ts            the recipe bank
    marketplace.ts        what each account type sees in the marketplace
    storageKeys.ts        every AsyncStorage key, in one place

  config/
    env.ts                typed access to environment variables
```

**Two rules this codebase keeps:**

1. Screens never hard-code a colour or a pixel value — everything comes from
   `constants/theme.ts` via `useTheme()`. That keeps light and dark mode
   consistent and makes a rebrand a one-file change.

2. Screens never call `fetch` directly. They call an api module
   (`services/api/*`), which routes to either the mock service or the real
   backend depending on `EXPO_PUBLIC_DEMO_MODE`. Switching the backend on is
   a config change, not a rewrite.

3. Freshness is never stored — it is computed from the expiry date every
   time it is shown (`utils/dates.ts`). A status written into the database
   would be wrong the next morning.

### On photos and detection

Receipt and photo scanning send an image to our backend, which calls the OCR
or vision service — the image never goes to a third party straight from the
app, and no provider key is shipped in the bundle. Detection is treated as a
suggestion, never a fact: you confirm every row, and low-confidence rows
start unticked.

### On failure

Every screen that loads data distinguishes three states: loading, failed, and
genuinely empty. The distinction matters more than it sounds — on the expiring
screen, treating "could not load" as "nothing to worry about" means reassuring
someone about food that may be going off. `components/ui/LoadFailed.tsx` is the
single place that says so, and it always offers a retry.

### On the three roles

`constants/navigation.ts` decides which tabs a role gets and what they are
called; `ROLE_ACCENTS` in `constants/theme.ts` decides the colour;
`components/home/` holds one home screen per role. Adding a fourth account
type is an entry in each, not a fourth copy of the app.

The status colours and the chart series do **not** change per role — green
still means good for everyone. Only identity changes; meaning does not.

### On barcode lookup

Open Food Facts is queried directly rather than through our backend, which is
allowed precisely because there is no key involved — there is nothing to
leak. Only the barcode is sent, never a photo and nothing about the user.
Coverage is good for packaged goods and patchy for local Indian brands, so
"not found" is a normal path that hands over to manual entry, not an error.

### On chart colours

The two chart series are not the app's status red and green. Those two are the
classic red-green confusion — measured at ΔE 3.7 under deuteranopia, against a
ΔE 8 threshold for telling two series apart — so a chart drawn in them is
unreadable to roughly one man in twelve. The pairs in `constants/theme.ts` were
checked against protan, deutan and tritan simulation on their own surface, and
dark mode has its own pair rather than a lightened copy of the light one. Every
bar also carries its number and every legend entry an icon, so nothing depends
on telling two colours apart.

### On distance

A listing stores coordinates, never a distance — distance depends entirely on
who is looking at it. The backend will compute it per request with a MongoDB
`2dsphere` index and `$geoNear`; demo mode does the same maths on the device
(`utils/geo.ts`). This is the same rule as freshness: anything that depends on
the viewer or on today's date is computed, not stored.

### On food safety

The app never tells anyone that food past its date is safe to eat. Where the
question comes up it hands the judgement back to the packaging and to how the
food was stored. Dates shown are the ones **you** recorded.

### On the numbers

Impact figures come only from the food log — what you marked used, and what you
logged as thrown away. Nothing is
estimated, and an account with no history shows `—` rather than an invented
achievement. Food you threw out is not quietly counted as food you saved.

### On the AI

In demo mode Annapurna AI is rule-based, and the app says so on screen rather than
implying a model is answering. Every reply is still computed from your real
inventory, so it says true things about your actual food. When a real model is
connected, `services/api/aiApi.ts` is the only file that changes — the screens
do not know the difference.

Recipe matching stays **on the device** even once the backend is live. It is
pure arithmetic over data the app already has, so there is no reason to send
your inventory anywhere to do it.

### On payment

Nothing is charged in the app. A reservation is an agreement to collect, and
money changes hands at collection — which is how this actually works between
a restaurant and someone picking up a thali. Payments would mean a gateway,
refunds and disputes, none of which belong in Phase 6.

---

## Configuration

Copy `.env.example` to `.env` and fill in what you have:

```bash
cp .env.example .env
```

Nothing is required yet — the app runs fully in demo mode
(`EXPO_PUBLIC_DEMO_MODE=true`) until the backend exists.

### On secrets

Anything named `EXPO_PUBLIC_*` is bundled into the app and readable by anyone
who installs it. Only public identifiers belong there — Google **client** IDs,
public API base URLs.

Real secrets — the MongoDB connection string, the AI provider key, SMS/OTP
gateway credentials — go in the **backend's** `.env`. The app calls our
backend; the backend calls the third party. This is also why Google sign-in
and OTP verification are backend features, not app features.

---

## Planned stack

| Layer | Choice |
|---|---|
| App | Expo + React Native + TypeScript (Android, iOS, web) |
| Navigation | Expo Router |
| Backend | Node.js + Express |
| Database | MongoDB (Atlas) |
| Auth | Google sign-in + phone OTP, both verified server-side |
| Images | Cloudinary |
| Notifications | Expo Notifications |
