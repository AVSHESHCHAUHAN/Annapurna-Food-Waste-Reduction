# Annapurna — Detailed Spec (v1 unless marked)

Companion to [`PLAN.md`](PLAN.md). This file lists every field, status,
confirmation and small detail. Items marked **[Q#]** depend on an open
question in §9.

---

## 1. Listing — what a post contains

### 1.1 Type
| Field | Rule |
|---|---|
| `kind` | `donation` or `sale`. Sale only for FSSAI-verified businesses |
| `price` (sale) | Per serving / unit, in ₹ |
| `originalPrice` (sale) | Required, so the discount % is shown honestly **[Q6]** |

### 1.2 Photos
- **Minimum 1, maximum 4.** First photo is the cover; donor can reorder.
- Camera capture offered first (`capture` on the file input); gallery allowed.
- Compressed in the browser before upload (target ≤ ~300 KB each, long edge ~1600 px).
- Uploaded to Blob storage first; the listing stores URLs only. Never base64.
- Each photo stores the upload time. Photos cannot be replaced after the
  first claim (prevents bait-and-switch); new photos may be added.

### 1.3 What the food is
| Field | Rule |
|---|---|
| `title` | e.g. "Veg biryani + raita", 3–60 chars |
| `category` | Cooked meal · Bakery (bread, cakes) · Sweets · Raw produce · Fruits · Packaged · Dairy |
| `diet` | **Required:** veg / egg / non-veg |
| `tags` | Jain, halal, no onion-garlic, mild (good for children) |
| `allergens` | Nuts, dairy, gluten, soy, sesame, seafood — or "none known" |
| `description` | Optional, 0–300 chars |
| `source` | Restaurant surplus · Event leftover · Mess / canteen · Home · Bakery end-of-day · Mandi |

### 1.4 Time — the most important fields
| Field | Rule |
|---|---|
| `preparedAt` | When it was **cooked / baked**. Required for cooked, bakery, sweets. Cannot be in the future |
| `packagedExpiry` | For packaged food: the printed expiry date |
| `storage` | Hot · Room temperature · Chilled · Frozen |
| `safeUntil` | Donor sets it. **Capped** by an admin-configured maximum per category × storage, counted from `preparedAt`. We do not invent the limits — admin sets them from a food-safety source **[Q11]** |
| `pickupWindow` | Start–end; must end before `safeUntil` |

Freshness ("cooked 2 h ago", "safe for 3 h more") is **computed on read**,
never stored.

### 1.5 Quantity
| Field | Rule |
|---|---|
| `quantity` + `unit` | Servings · kg · pieces · packets · trays |
| `approxServings` | Required when unit isn't servings (so impact can be counted) |
| `remainingQuantity` | Managed by the server only |
| `minPerClaim` / `maxPerClaim` | Optional. Stops one buyer taking everything from a sale **[Q7]** |

### 1.6 Packing and handover
| Field | Rule |
|---|---|
| `packing` | Packed · Bring containers · Partly packed |
| `containersNeeded` | If "bring containers": rough count / size |
| `vehicleHint` | Fits on a bike · Needs a car / auto (useful now, required in v2) |

### 1.7 Pickup place
| Field | Rule |
|---|---|
| `address` | Picked from saved addresses or new; pin dropped on a map |
| `landmark`, `gateNotes` | "Gate 2, ask for kitchen" |
| `contactName`, `contactPhone` | Shown only after a claim is confirmed **[Q5]** |
| Visibility | Before claim: area name + distance only. After claim: exact pin + address |

### 1.8 Safety checklist (all must be ticked to post)
1. Food is **untouched** — not served from plates **[Q3]**
2. Prepared and handled hygienically, with clean utensils
3. Kept covered
4. Stored at the right temperature since cooking
5. Not reheated more than once
6. Photos are of this food, taken today
7. Declaration: "To the best of my knowledge this food is safe to eat." Stored with time + user.

### 1.9 Small things
- **Draft auto-save** — closing the form loses nothing.
- **"Post again"** — copy a previous listing (great for daily messes).
- Preview screen before publishing (§4).
- Edit allowed until the first claim; after that only "add photos",
  "extend pickup window" (never past `safeUntil`) and "cancel".

---

## 2. Listing and order statuses

### 2.1 Listing
```
draft → active → reserved (nothing left) → completed
          ↓  ↘                ↓
     cancelled  expired   (released stock reopens to active)
```
- `expired`: sweeper job at `safeUntil` or pickup-window end.
- Partial claims keep it `active` while `remainingQuantity > 0`.

### 2.2 Claim (donation) / Order (sale)
| Status | Set by | Meaning |
|---|---|---|
| `requested` | Claimer | Only if donor approval is on **[Q1]** |
| `confirmed` | System / donor | Stock reserved. Address + contact revealed. Handover code created |
| `on_the_way` | Claimer | "I'm leaving now", with ETA |
| `arrived` | Claimer | Tells the donor to bring the food out |
| `picked_up` | Donor, by typing the code | Handover done |
| `completed` | System | After receiver's quick check (§4.6) or 2 h later |
| `cancelled_by_claimer` | Claimer | Reason required; stock released |
| `cancelled_by_donor` | Donor | Reason required; claimer alerted |
| `no_show` | System | Pickup window passed; stock released; strike recorded |
| `expired` | System | Pending request not answered in time |

Every status change is one guarded atomic update (current status in the
filter). The order page shows a **timeline** with the time of each step.

---

## 3. Order tracking (what each side sees)

**Claimer / buyer:** status timeline · pickup window countdown · "safe until"
countdown · address + **Navigate** button · **Call** / **WhatsApp** donor ·
handover code (big, readable) · cancel.

**Donor:** list of claims on each listing · who claimed (name, verified badge,
rating in v2) · status timeline · "Arrived" alert · **Enter code** button ·
cancel with reason.

**v2:** volunteer live location during delivery; three-party timeline.

**Navigation:** opens the phone's maps app with directions to the pin
(Google Maps directions URL; Apple Maps on iPhone). No in-app turn-by-turn.

**Updates:** v1 refreshes the order page every ~15 s while open + push
notifications. Live streaming updates are a v2 upgrade.

---

## 4. Confirmations — every irreversible step asks once

| # | Moment | Confirmation shows |
|---|---|---|
| 4.1 | Publish listing | Full preview: photos, diet, quantity, safe-until, address, checklist ticked |
| 4.2 | Claim / buy | Quantity, pickup window, distance, "Can you reach before HH:MM?", price (sale) |
| 4.3 | Cancel (either side) | Reason list + "this affects your reliability" for late cancels |
| 4.4 | Handover | Donor enters code → "Handed over 20 servings to X at HH:MM" |
| 4.5 | Delete account | Type DELETE; what is erased vs kept (handover records kept for legal reasons) |
| 4.6 | After pickup | Receiver: "Was the food as described?" Yes / Report a problem (feeds trust) |
| 4.7 | Admin approve / reject | Reason required on reject; user is told why |

Plus small confirmations: "Phone verified", "Listing live — 6 NGOs alerted",
"Address will be shared only after a claim".

---

## 5. Notifications

| Event | To | Channel (v1) |
|---|---|---|
| New donation nearby | Nearest verified NGOs | Push + n8n (escalates after 10 min) |
| New claim / order | Donor | Push |
| Claim confirmed | Claimer | Push |
| On the way / arrived | Donor | Push |
| Cancelled / no-show | Other side | Push |
| 30 min before safe-until, unclaimed | Donor | Push ("extend radius?") |
| Expired | Donor | In-app |
| Verification approved / rejected | User | Push + email |

User settings: per-type on/off, quiet hours (except their own active orders),
alert radius for NGOs.

---

## 6. Navigation (inside the app)

One config-driven nav per role. Phone: bottom tabs. Laptop: left sidebar.

| Role | Tabs |
|---|---|
| Donor | Home · Post · My listings · Orders · Profile |
| Buyer | Deals · Map · My orders · Profile |
| NGO | Food · Map · My claims · Profile |
| Admin | Queue · Reports · Stats |

Everywhere: language button (§10), theme switch, notification
bell, offline banner, verified badge on profiles.

Every list screen has **four** states: loading, failed (with retry), empty
(with a next step), data.

---

## 7. Accounts and profile — small things

- Saved addresses (home, restaurant branch 1, 2…)
- Multiple branches for one business, each with its own address and FSSAI number (v2)
- Verification status page: what's submitted, what's missing, why rejected
- Reliability shown to others: completed pickups, no-shows (count, not %, until enough data)
- Logout everywhere; active sessions list
- Download my data; delete account

---

## 8. Integrations (v1)

| Integration | Used for |
|---|---|
| Azure Blob | Photos and verification documents (documents in a **private** container) |
| SMS gateway | Phone verification, no-smartphone handover codes |
| Email | Password reset, verification results |
| Web Push | All push notifications |
| Maps provider | Map tiles, address search, address → coordinates |
| n8n | New-donation alerts + escalation. Server sends a **signed** webhook; n8n never touches the database |

---

## 9. Decisions (answered 2026-11-23)

| # | Question | Decision |
|---|---|---|
| Q1 | Who confirms a claim | First come, first served; no donor approval. `requested` status unused in v1 |
| Q2 | Unclaimed donation near expiry | Stays NGO-only in v1 |
| Q3 | Plate leftovers | Never. Untouched food only (checklist item 1) |
| Q4 | Home donors in v1 | No. Businesses only in v1; homes later |
| Q5 | Phone numbers | Real number shown after a confirmed claim; no masking service |
| Q6 | Minimum sale discount | Sale price must be **at least 40% below** the original price, and the original price is always shown |
| Q7 | Partial claims | Allowed; donor may set min/max per claim |
| Q8 | Delivery | Pickup only in v1 |
| Q9 | Pilot city / area | No fixed city: works anywhere in India; grows where restaurants join. Radius filter 3 / 5 / 8 / 11 / **14 km max**, default 8 km |
| Q10 | Time available | No deadline. Build properly, phase by phase |
| Q11 | Food-safety time limits | Claude researches FSSAI guidance and proposes; admin approves the values |
| Q12 | Name | **Annapurna**. Renamed in the code 2026-11-23; the legacy Expo app and the database keep the old name until they are replaced |
| Q13 | Monthly budget after credits | **Up to ₹4,000 / month** total (raised from ₹2,000). Do not compromise quality to save money. Every paid service is checked against this in phase 0 |
| Q14 | NGOs / restaurants lined up | None yet. Onboarding the first ones is part of phase 6 |
| Q15 | Languages in the first release | **English + Hindi.** Others switched on once a native speaker has reviewed them (§10) |
| Q17 | Website or native app | **Installable website (PWA)**; Play Store listing of the same app before launch |
| Q18 | Design | **Approved** 2026-11-23 (colours, type, cards, tracking, forms, bottom menu). Buttons stay green |
| Q19 | Own domain | **`annapurna.my.id`**, bought at Hostinger 2026-11-23 (~₹129/yr; check the renewal price). `app.` = the app (Static Web Apps, Free), `api.` = the server (App Service B1); the same site, so the secure login cookie works (`my.id` is on the Public Suffix List). Email sent from `DoNotReply@annapurna.my.id` (SPF + DKIM + DMARC). Advice on record: `.in` looks more trustworthy in India; moving registrar later is easy, changing the name means everyone reinstalls |
| Q20 | Google sign-in | **Yes** (decided 2026-11-23). Set up in step 1.4 |
| Q16 | Logo | Pot of rice held by two hands (§11) |

---

## 10. Languages — everyone uses it in their own language

Many users read neither English nor Hindi. So:

- **Language is chosen on the very first screen**, before signup, each
  option written in its own script (English, हिन्दी, বাংলা, मराठी, తెలుగు,
  தமிழ், ગુજરાતી, ಕನ್ನಡ, മലയാളം, ਪੰਜਾਬੀ, ଓଡ଼ିଆ, اردو). Pre-selected from the
  phone's language. Nobody should have to find "Settings" in English.
- Changeable any time: Settings → Language, and the language button in the header.
- **Everything is translated:** menus, buttons, messages, errors,
  notifications, emails, SMS, terms and privacy. Each SMS language
  version needs its own DLT-registered template.
- **Picked, not typed:** diet, category, storage, packing, units,
  checklist and cancel reasons are chosen from lists, so they always
  appear in the reader's language. The posting form keeps typing to a
  minimum (title and optional notes).
- **Typed text** (title, description, gate notes, reports) is shown as
  written, with a **Translate** button. The server translates it and stores
  the result once per listing per language, so nothing is paid for twice.
  Provider to compare on quality for Indian languages and on price:
  Bhashini (Government of India), Azure AI Translator, Google Cloud
  Translation. **Not chosen yet** — v1 if one fits the budget, else v2.
- Numbers, money, dates and times are formatted for the chosen language.
- **No language ships without a native speaker's review.** Machine
  translation is a first draft only.
- Urdu is right-to-left: the layout must mirror. Decide whether Urdu is in
  the first set.
- Later: a **Listen** button that reads a listing aloud with the phone's
  built-in voice, for people who find reading hard (depends on the phone
  having a voice for that language).

## 11. Brand

- **Logo:** a pot of rice held by two hands. Chosen 2026-11-23 from two
  AI-generated options; the other lost its steam, wheat and light-yellow
  hand at 32–48 px. Source: [`brand/annapurna-logo-source.webp`](brand/annapurna-logo-source.webp).
- Shown on a white rounded tile in both light and dark mode. App icons are
  generated from the source; the Android icon keeps the logo inside the
  round safe area.
- Before trademark registration or print use: have a designer redraw it as
  a clean vector, and run a reverse image search for look-alikes.
- Interface colours (approved): green = donations and main actions,
  saffron = sales. The logo's saffron matches the sale colour.
