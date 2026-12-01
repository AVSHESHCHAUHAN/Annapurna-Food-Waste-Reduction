import type { RefusalReason } from '../config/quality.js';
/**
 * The shapes the app already expects.
 *
 * These mirror `src/types/index.ts` in the app, deliberately field for field.
 * The client is written and shipped; the backend's job is to match its
 * contract, not to invent a tidier one and make the app adapt.
 *
 * Two things the client depends on that are easy to break:
 *  - every record uses `id`, never `_id`
 *  - dates are ISO strings, never Date objects
 */

/**
 * Who someone is in the app (docs/PLAN.md §3). Admin is not a type: it is
 * the `isAdmin` flag, set only by `npm run admin:grant`, never at sign-up.
 * Volunteers arrive in v2; home donors after v1.
 */
export type AccountType = 'buyer' | 'business' | 'ngo';

/** Stored by the first app as 'consumer'; read as 'buyer' (see toUser). */
export const LEGACY_BUYER = 'consumer';

/** Languages the app and its emails are offered in (docs/SPEC.md §10). */
export type Language = 'en' | 'hi';

/**
 * Whether we have checked that a business or NGO is who it says it is.
 *
 * A household has nothing to verify, so it starts `verified`. A business or
 * NGO starts `unverified` and cannot list food until an admin approves it.
 */
/** The document types accepted for verification, checked by content. */
export type RegistrationKind = 'darpan' | 'trust' | 'society' | 'section8';

export type DocumentType = 'application/pdf' | 'image/jpeg' | 'image/png';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  accountType: AccountType;
  avatarUrl?: string;
  businessName?: string;
  registrationId?: string;
  verificationStatus: VerificationStatus;
  /** 14 digits — every Indian food business needs one. */
  fssaiNumber?: string;
  /** Why an application was rejected, shown to the applicant. */
  verificationNote?: string;
  verifiedAt?: string;
  /** Where the uploaded licence/registration document is kept (a private
   *  storage key, never a public URL). Only the server and admins read it. */
  verificationDocKey?: string;
  /** How an NGO proved itself: its NGO Darpan ID, or (no Darpan ID) the
   *  registration number of its trust, society or Section 8 company. NGOs
   *  without a Darpan ID get 2 free donations, then pay (decided 2026-11-24;
   *  enforced when claims are built, phase 4). */
  registrationKind?: RegistrationKind;
  verificationDocType?: DocumentType;
  /** When the applicant last sent their details for checking. */
  verificationSubmittedAt?: string;
  isAdmin?: boolean;
  /** True once the person has entered a code sent to this address. Until
   *  then the account cannot sign in. */
  emailVerified: boolean;
  /** Language for emails and, later, notifications. */
  language: Language;
  createdAt: string;
};

/**
 * What a successful sign-in returns. `token` is the short-lived access token
 * (15 minutes); the long-lived refresh token travels only in an httpOnly
 * cookie and never appears in a response body.
 */
export type AuthSession = {
  token: string;
  tokenExpiresAt: string;
  user: User;
};

export type FoodCategory =
  | 'fruits'
  | 'vegetables'
  | 'dairy'
  | 'grains'
  | 'snacks'
  | 'beverages'
  | 'frozen'
  | 'other';

export type StorageLocation = 'fridge' | 'freezer' | 'pantry' | 'counter';

export type FoodItem = {
  id: string;
  userId: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  purchaseDate: string;
  expiryDate: string;
  storageLocation: StorageLocation;
  price?: number;
  imageUrl?: string;
  barcode?: string;
  notes?: string;
  consumed: boolean;
  createdAt: string;
};

export type ActivityKind = 'added' | 'consumed' | 'discarded' | 'removed';

export type ActivityEvent = {
  id: string;
  userId: string;
  itemId: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  price?: number;
  kind: ActivityKind;
  at: string;
};

export type Coordinates = { lat: number; lng: number };

export type ListingKind = 'donation' | 'sale';
export type FoodType = 'veg' | 'egg' | 'nonveg';
export type Allergen = 'nuts' | 'dairy' | 'gluten' | 'soy' | 'seafood';
export type Temperature = 'hot' | 'chilled' | 'room';
export type Fulfilment = 'pickup' | 'delivery' | 'both';
export type ListingStatus = 'active' | 'reserved' | 'collected' | 'expired';

export type Listing = {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerType: AccountType;
  title: string;
  description?: string;
  category: FoodCategory;
  /** How much was listed. Never changes after creation. */
  quantity: number;
  /** How much is still bookable. Only ever changed by an atomic $inc. */
  remainingQuantity: number;
  unit: string;
  kind: ListingKind;
  price: number;
  originalPrice?: number;
  location: Coordinates;
  area: string;
  fulfilment: Fulfilment;
  availableUntil: string;
  imageUrl?: string;
  status: ListingStatus;
  createdAt: string;
  /* Cooked-food details (phase 2, 2026-11-24). Optional so older records
     still read. The exact pickup address is NOT here: listings are public,
     the address goes only onto a claim (see ListingRepository.pickupAddress). */
  foodType?: FoodType;
  allergens?: Allergen[];
  temperature?: Temperature;
  /** Packed by the business, or the receiver brings containers. */
  packed?: boolean;
  cookedAt?: string;
  pickupUntil?: string;
  /** Our own photo URLs (/v1/media/photos/…), never data URIs (rule 11). */
  photos?: string[];
  /** How the food is made, as the business declares it (healthy, no oil, Jain…). Shown as "declared". */
  tags?: FoodTag[];
  /** Sales only: a 1+1 deal, or a combo (what is in it: `offerNote`). The price is per deal. */
  offer?: Offer;
  offerNote?: string;
  /** What kind of food. Missing means cooked (every listing before homes could donate). */
  itemKind?: ItemKind;
  /** Packaged food and groceries: the date printed on the pack (YYYY-MM-DD). */
  bestBefore?: string;
  /** Packaged food and groceries: roughly how much the whole listing weighs, for impact. */
  weightKg?: number;
  /** Weight and volume units: the size of one portion ("500" g). See config/units.ts. */
  portionSize?: number;
};

/** Cooked food (businesses), or sealed packaged food and dry groceries (anyone, never home-cooked). */
export const ITEM_KINDS = ['cooked', 'packaged', 'grocery'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const FOOD_TAGS = ['healthy', 'no_oil', 'low_oil', 'no_maida', 'no_cornflour', 'jain', 'no_onion_garlic', 'high_protein', 'sugar_free'] as const;
export type FoodTag = (typeof FOOD_TAGS)[number];
export const OFFERS = ['bogo', 'combo'] as const;
export type Offer = (typeof OFFERS)[number];

/** Distance belongs to the viewer, not the listing — added per request. */
export type NearbyListing = Listing & { distanceKm: number };

export type ClaimStatus = 'pending' | 'accepted' | 'collected' | 'cancelled' | 'rejected' | 'refused';

export type Claim = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingKind: ListingKind;
  claimantId: string;
  claimantName: string;
  ownerId: string;
  ownerName: string;
  area: string;
  fulfilment: Fulfilment;
  quantity: number;
  unit: string;
  /** Copied from the listing at claim time (weight and volume units). */
  portionSize?: number;
  total: number;
  /** What it would have cost at the listing's original price (sales with one). For "you saved". */
  originalTotal?: number;
  status: ClaimStatus;
  availableUntil: string;
  /** A pending claim stops holding stock after this. The sweeper cancels it. */
  expiresAt: string;
  /** Contact and exact location are copied in ONLY on acceptance. */
  claimantPhone?: string;
  ownerPhone?: string;
  pickupLocation?: Coordinates;
  pickupAddress?: string;
  /** Four digits, generated on acceptance. The claimant shows it at pickup. */
  pickupCode?: string;
  collectedAt?: string;
  createdAt: string;
  updatedAt: string;
  /** The listing's first photo and pickup deadline, copied at claim time. */
  photo?: string;
  pickupUntil?: string;
  /** Food saved, in kg, written when the handover is confirmed (servings × KG_PER_MEAL). */
  quantityKg?: number;
  /** When the "pickup closes soon" reminder went out (once per claim). */
  remindedAt?: string;
  /** The claimant refused the food at pickup (status 'refused'). */
  refusal?: { reason: RefusalReason; note?: string };
  refusedAt?: string;
  /** The claimant's rating after a collected pickup: once, never edited. */
  review?: ClaimReview;
};

export type ClaimReview = { stars: number; comment?: string; at: string };

/** A business's standing, computed on read from its collected pickups. */
export type Rating = { average: number; count: number };
/** A review as the public sees it: the reviewer's first name only. */
export type PublicReview = { stars: number; comment?: string; at: string; by: string };

/**
 * A user record as stored — the only place the password hash exists.
 * Push tokens live here too: they are device addresses, not profile data,
 * and nothing sends them back to the app.
 */
export type StoredUser = User & {
  passwordHash: string | null;
  pushTokens: string[];
  /** Bumped by "log out everywhere" and by a password reset: every access
   *  token carries the version it was issued under and stops working when
   *  this moves on. */
  tokenVersion: number;
  /** Set when the person deleted their account (the record holds nothing personal). */
  deletedAt?: string;
};

/** What an erased account is called on old orders. */
export const ERASED_NAME = 'Deleted account';
/** Unique, never deliverable (.invalid is reserved), so the address is free to sign up again. */
export const erasedEmail = (id: string) => `deleted-${id}@deleted.invalid`;

/* --------------------------- Business profiles --------------------------- */

export const BUSINESS_TYPES = ['restaurant', 'cloud_kitchen', 'cafe', 'bakery', 'sweet_shop', 'caterer', 'hotel', 'hostel_mess', 'canteen', 'other'] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];
export const CUISINES = ['north_indian', 'south_indian', 'chinese', 'mughlai', 'street_food', 'continental', 'italian', 'bakery', 'sweets', 'thali', 'beverages', 'healthy'] as const;
export type Cuisine = (typeof CUISINES)[number];
export const BUSINESS_FEATURES = ['pure_veg', 'jain', 'bulk_orders', 'party_orders', 'packed_meals', 'home_style'] as const;
export type BusinessFeature = (typeof BUSINESS_FEATURES)[number];
export const PAYMENT_OPTIONS = ['upi', 'cash', 'card'] as const;
export type PaymentOption = (typeof PAYMENT_OPTIONS)[number];
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** One day: closed, or open from–to ("HH:MM", India time). A close before the open means past midnight. */
export type DayHours = { closed: true } | { closed: false; open: string; close: string };

/**
 * What a business tells us about itself. Public: name, type, cuisines,
 * area, city, hours, features, payments, links. Private (only to someone
 * with a reservation, like the pickup address): the street address, landmark,
 * phone and WhatsApp. Never public: GSTIN (admins only).
 */
export type BusinessProfile = {
  userId: string;
  name: string;
  type: BusinessType;
  cuisines: Cuisine[];
  address: string;
  landmark?: string;
  area: string;
  city: string;
  state: string;
  pin: string;
  location: Coordinates;
  hours: Record<Weekday, DayHours>;
  /** e.g. "Closed on Diwali and Holi". */
  holidays?: string;
  phone: string;
  whatsapp?: string;
  gstin?: string;
  features: BusinessFeature[];
  payments: PaymentOption[];
  zomatoUrl?: string;
  swiggyUrl?: string;
  updatedAt: string;
};

/** What anyone may see of a business. */
export type PublicBusiness = Pick<
  BusinessProfile,
  'name' | 'type' | 'cuisines' | 'area' | 'city' | 'hours' | 'holidays' | 'features' | 'payments' | 'zomatoUrl' | 'swiggyUrl' | 'location'
> & { id: string; verified: boolean; distanceKm?: number };
