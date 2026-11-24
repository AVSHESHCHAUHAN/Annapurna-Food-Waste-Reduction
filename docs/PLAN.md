# Annapurna — Project Plan

Food-sharing platform for India. Connects people and businesses with extra
food to people who need it, and stops waste before it happens.

Last updated: 2026-11-23. Status: **plan only — no new code written yet.**

---

## 1. What it is

An installable web app (PWA) that works on phone and laptop.

Every listing is **either a donation or a sale**, chosen by the business at
the moment of posting:

| Listing type | Who can post | Who can take it | Money |
|---|---|---|---|
| **Donation** | Any verified donor (business or home) | Verified NGOs only | Free |
| **Sale** (cheap surplus) | Verified businesses with FSSAI licence only | Any signed-up buyer, incl. NGOs | Buyer pays the business at pickup (see §7) |

Homes can donate but **cannot sell** — selling food needs FSSAI
registration.

## 2. Why not Swiggy / Zomato

Their food-rescue programmes cover only their own partner restaurants
and act after food is already wasted. Annapurna:

- Covers everyone else: weddings, hostel messes, temples, gurudwaras,
  canteens, mandis, homes.
- Prevents waste, not just rescues it (event mode, waste prediction).
- Routes every kilo somewhere: people → animals → compost/biogas.
- Works without an app (WhatsApp posting) and for donors without
  smartphones (SMS fallback).
- Works in the user's own Indian language, not only English.
- Gives donors a handover record that protects them, which removes the
  biggest reason they throw food away.
- Lets NGOs post what they **need**, not only take what exists.

## 3. Roles

| Role | Who | Does |
|---|---|---|
| **Donor** | Restaurant, hostel, wedding hall, caterer, temple, home | Posts food (donation, or sale if a verified business) |
| **Buyer** | Any individual | Buys cheap surplus nearby |
| **NGO / Receiver** | Shelters, food banks | Claims donations, posts needs |
| **Volunteer** | Students, individuals | Picks up and delivers (v2) |
| **Admin** | Us | Verifies, moderates, reports |

## 4. Pages

- **Public:** Home, How it works, Impact, About, Contact, Login / Signup, Terms, Privacy
- **Donor:** Post food, My listings, Track status, My impact
- **Buyer:** Browse deals, My orders
- **NGO:** Food map / list, Claim food, Pickup history, Verification, Post a need (v2)
- **Volunteer:** Pickup tasks, Route map (v2)
- **Admin:** Verify businesses and NGOs, Reports queue, Stats dashboard

## 5. Build order

### Version 1 — Donor + NGO + Buyer, end to end

**Accounts**
- Email + password signup, email verified by a 6-digit code. **Until DLT
  registration is approved, every code goes by email** (decided 2026-11-23);
  the phone number is collected but shown as unverified, and SMS
  verification is switched on once DLT is approved
- Password reset by email OTP (SMS only if no email) — §6
- Business verification: FSSAI licence number + certificate upload, admin approves
- NGO verification: NGO Darpan ID, registration certificate, 12A/80G, admin approves

**Posting**
- Choose **Donation** or **Sale** (sale only for verified businesses; price required)
- Photo, quantity in **servings**, cooked time, **safe-until** time
- Food type: veg / egg / non-veg, plus Jain, halal, allergens (nuts etc.)
- Hot / chilled, packed or "bring containers"
- Pickup address — **exact address hidden until claimed**; area + distance shown before
- Food safety checklist + declaration checkbox before posting

**Finding**
- List + map, nearest first, distance filter (3–14 km, default 8 km, max 14), food-type filter
- Only shown if it can be reached before its safe-until time

**Claiming / buying**
- One atomic reservation (no double booking) — same rules as today's server
- Handover OTP at pickup: receiver holds code, giver types it (§6)
- No-show: auto-release after a timeout, strike count against repeat no-shows
- Donor can cancel; claimer is alerted

**Alerts**
- n8n: new donation → alert nearest verified NGOs immediately
- Escalation: no response in 10 min → next NGOs, then wider radius
- Web push notifications (iPhone only once the PWA is installed, iOS 16.4+)

**Housekeeping**
- Auto-expire past safe-until (a sweeper job, not a TTL index)
- Report button → admin queue → admin can block
- Minimal admin: verification queue + reports queue
- Every screen in the user's own language, chosen on the first screen (`SPEC.md` §10); light + dark mode
- Terms, privacy policy, account deletion

### Version 2 — Volunteers, maps, trust

- Volunteer role: ID check, emergency contact, vehicle type, opt-in for late tasks
- Two-point handover OTP: pickup and delivery (§6)
- Route map, live trip share
- Match task size to vehicle (bike vs car)
- Ratings for donors, NGOs, volunteers
- Recurring donations ("every day at 10 pm")
- **Event mode:** caterer registers a wedding date in advance, NGO pre-booked
- **NGO needs posts:** "150 veg meals Saturday 7 pm" → donors commit
- **WhatsApp posting:** voice note "20 roti bachi hai" → n8n + AI → listing
- Raw produce from mandis and farms
- Donor handover record (timestamps, photos, checklist, OTPs) as a downloadable PDF

### Version 3 — Intelligence and recognition

- AI photo check: guesses food type and quantity
- Impact certificates for businesses (ESG reporting — see §8 on CSR)
- Leaderboard of top donors
- Full admin dashboard and reports
- Waste prediction for hostel messes (starts as day-of-week averages)
- 3-level routing: people → animal shelters / gaushalas → compost / biogas
- Bulk-waste-generator compliance reports (§8)
- Campus volunteer network with logs for NSS officers to sign off

### Parked (decide later)

- Household grocery expiry tracking + "share with a neighbour" — no barcode scanning
- Missed-call / IVR for NGOs without smartphones

## 6. OTP design

**Principle:** handover codes are shown in the app, not sent by SMS. SMS
only for phone verification, password reset without email, and donors with
no smartphone.

### Handover

Rule: **the receiver of the food holds the code and reads it out; the giver
types it in.**

| Point | Code shown on | Typed by | Version |
|---|---|---|---|
| Pickup (donor → NGO/buyer) | NGO/buyer app | Donor | v1 |
| Pickup (donor → volunteer) | Volunteer app | Donor | v2 |
| Delivery (volunteer → NGO) | NGO app | Volunteer | v2 |

- Random code generated when the claim is accepted; **only a hash is stored**
- Single use, expires at safe-until, locks after 5 wrong attempts
- Verifying the code and advancing status is **one guarded update**
- Each success records time and location → donor's handover record
- No smartphone: the code goes to the giver by SMS instead

### Password reset (built in phase 1 step 1.1)

1. User enters email. Response is always "If an account exists, we sent a code."
2. 6-digit code, HMAC-hashed, 10 min, 5 attempts, a new code at most once a
   minute and 5 an hour per account, plus 5 emails an hour per address and
   20 tries per 15 minutes per IP
3. The code and the new password go in one request (no separate reset token)
4. New password set → every device signed out; the address counts as verified

### Sign-up and sessions (built in phase 1 step 1.1)

- Sign-up sends a code; the account cannot sign in until the code is entered.
  Signing up again with an address nobody has proved replaces the details;
  a verified address is never touched (its owner gets an email instead).
- Signed in = a 15-minute access token (body) + a 30-day refresh token in an
  httpOnly, SameSite=Strict cookie, rotated on every refresh. A replayed old
  token revokes that device. "Log out everywhere" and a password reset end
  every device and every access token at once.

### India SMS blocker

TRAI **DLT registration** (sender ID + every message template) is mandatory
before any business SMS works. Approval can take days to weeks. **Start it
before coding the SMS part.**

## 7. Payments for sales

**Proposal for v1: no money passes through Annapurna.** The buyer pays the
business directly at pickup (UPI or cash); the OTP confirms the handover.

Why: taking payments means a payment gateway, refunds and disputes, and
possibly tax obligations as an e-commerce operator. **Unverified — needs a
CA's opinion before we ever collect money.**

## 8. Legal and compliance (verify before relying on any of this)

- **DPDP Act 2023** (data protection): consent, purpose, account deletion.
  Which rules are in force now is unconfirmed.
- No Good Samaritan law for food donors in India → the handover record
  and the posting declaration matter.
- FSSAI has surplus-food distribution regulations (2019). Exact
  obligations on donors and NGOs to be checked.
- **CSR:** unsure whether in-kind food counts as CSR spend under Section 135,
  and in-kind donations likely do not qualify for 80G. Pitch certificates as
  ESG / sustainability reporting until a CA confirms.
- **Solid Waste Management Rules 2016** define "bulk waste generators"
  (hotels, halls, messes). If they apply as expected, a compliance record
  is a reason to use Annapurna, not just charity. Threshold to be checked.
- FoSCoS (FSSAI) has no public licence-check API that we know of → manual
  admin check for now.

## 9. Cloud services (prices not yet checked)

| Need | Service |
|---|---|
| PWA hosting | Azure Static Web Apps (free tier) |
| API | Azure App Service, Linux, Node |
| Database + geo queries | Azure DocumentDB (MongoDB vCore), free tier — already set up |
| Photos | Azure Blob Storage |
| SMS OTP | MSG91 or similar + DLT |
| Email | **Azure Communication Services Email** (chosen 2026-11-23; ~$0.00025 per email, paid from Azure credits). Own domain needed before launch so codes don't land in spam |
| Push | Web Push (VAPID) |
| Maps + geocoding | Google Maps / Ola Maps / Mappls — compare prices first |
| Alerts / automation | n8n (self-hosted on Azure or n8n Cloud) |
| Monitoring | Application Insights + **Azure budget alerts from day one** |
| Secrets | App Service settings / Key Vault |

Not needed now: barcode scanning (dropped), AI (v3).

## 10. Operations and launch

- **Impact method:** write down how meals, kg and CO₂ are counted before
  showing any number. Certificates and leaderboard depend on it.
- **Launch:** one city area. Onboard 5–10 NGOs and ~20 donors by hand first.
  WhatsApp helpline for support.
- **Money to run it:** food stays free; options are paid compliance/ESG
  reports for businesses, CSR sponsors, municipal partnerships.
- Staging environment separate from production; CI on every push.
- Backups, uptime alerts, admin audit log.
- Fast on cheap Android phones and weak networks; compress photos before
  upload; OTP entry works on a flaky connection.

## 10a. Phases to first production deployment

Version 1 is delivered in **7 phases (0–6)**. Each phase ends with something
working on the staging URL that you can try on your phone. Production
launch is the end of phase 6.

| Phase | Name | Done when |
|---|---|---|
| 0 | Foundations | Empty but installable PWA on a staging URL; CI green; Azure budget alert set; DLT registration submitted; theme, language system (English + Hindi first), light/dark working |
| 1 | Accounts + verification | Signup, login, email code (SMS after DLT), password reset, roles, FSSAI / NGO document upload, admin approval queue, terms + privacy, delete account |
| 2 | Posting | Full listing form (`SPEC.md` §1), photos to Blob, checklist, drafts, my listings, edit/cancel, auto-expire sweeper |
| 3 | Finding | List + map, distance and diet filters, nearest first, hidden address, only reachable-in-time food |
| 4 | Claim, buy, track, hand over | Atomic reservation, statuses + timeline, handover code, cancel, no-show release, push notifications, report button |
| 5 | n8n alerts | New donation → nearest NGOs, 10-min escalation, end-to-end test with a real phone |
| 6 | Hardening + launch | Security review, backups, monitoring, error pages, every launch language reviewed by a native speaker, 5–10 NGOs and ~20 donors onboarded, **production deploy** |

**Status:** phase 0 done 2026-11-23 (live at the Azure address, 22/22 phone
checks). Phase 1 steps, one pull request each:

| Step | What | Status |
|---|---|---|
| 1.1 | Server: email codes, password reset, revocable sessions | Done (#4) |
| 1.2 | Server: roles for the new plan (buyer / business / NGO; admin never self-registered) | Done (#5) |
| 1.3 | Server online (Azure App Service) + Azure Communication Services Email | Done (#6): live at `api.annapurna.my.id`, database `annapurna`, real sign-up and reset tested |
| 1.4 | Web: sign-up, code, login, reset screens (EN/HI), wired to the live server | Done (#7) |
| 1.5 | Business/NGO documents + admin approval queue | In review (#8) |
| 2–4 (first version) | Post, find, claim/reserve, hand over with a code; food photos; dashboards; pricing page | Built 2026-11-24 for the partner demo; PR after #8 |
| | *Decided 2026-11-24:* NGOs without an NGO Darpan ID verify with their trust / society / Section 8 number + certificate (checked by hand). They get **2 free donations, then a fee**; stored as `registrationKind`, enforced with claims in phase 4 (price and payment provider decided then) | |
| 1.6 | Terms, privacy, delete account; Google sign-in if wanted | |

After launch: v2 (volunteers, two-point OTP, ratings, event mode, needs,
WhatsApp) and v3 (AI photo check, certificates, leaderboard, dashboards)
are planned as phases 7+ once v1 has real users.

## 10b. Proposed stack (pending approval)

| Layer | Choice | Why |
|---|---|---|
| Web app | React + TypeScript + Vite | Fast, simple, huge ecosystem |
| PWA | vite-plugin-pwa (Workbox) | Install prompt, offline shell, update handling |
| Routing | React Router | Standard |
| Server data | TanStack Query | Built-in loading / error / empty states, retries, polling |
| Local state | zustand | Already used; tiny |
| Forms | react-hook-form + zod | **Same zod schemas shared with the server** |
| Styling | Tailwind CSS on CSS-variable theme tokens | Light/dark via tokens; no hard-coded colours |
| Languages | react-i18next | Every launch language; typed text translated by the server (`SPEC.md` §10) |
| Map | MapLibre GL or Leaflet + chosen provider | Provider still open |
| Server | Existing Express + TypeScript + Mongoose + zod | Booking/claim logic already correct |
| Auth | Short-lived access token + refresh token in an httpOnly cookie | Safer than tokens in browser storage |
| Jobs | Sweeper inside the API process (expiry, no-show) | No extra service to pay for |
| Tests | node:test (server), Vitest (web), Playwright (end-to-end) | |
| Layout | `web/`, `server/`, `shared/` (zod schemas, types) | npm workspaces |

Exact library versions are chosen and checked at phase 0, not guessed here.

## 11. Open decisions

1. ~~Frontend stack~~ **Decided 2026-11-23:** installable website (PWA),
   React + Vite + TypeScript, written fresh in `web/`. Play Store listing of
   the same app before launch.
2. **What happens to the existing code.** `resqfood/` (Expo app) and
   the server (now `server/`, renamed 2026-11-23) stay until replaced. Proposal: build the new web app
   fresh; evolve the server rather than rewrite it — its atomic booking,
   claim locking, geo queries and Azure setup already match this plan.
   Delete the Expo app only after the new web app reaches parity.
3. Maps provider (after price comparison).
4. SMS provider (after price comparison and DLT).
