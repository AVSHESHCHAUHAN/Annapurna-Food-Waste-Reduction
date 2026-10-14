/**
 * Shared domain types.
 *
 * These mirror what the MongoDB collections will hold, so moving from the
 * mock services to the real backend is a swap of implementation, not a
 * reshape of every screen.
 */

export type AccountType = 'consumer' | 'business' | 'ngo';

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  accountType: AccountType;
  avatarUrl?: string;
  /** Businesses only — shown on their listings for trust. */
  businessName?: string;
  /** NGOs only — the registration number shown on their profile. */
  registrationId?: string;
  createdAt: string;
};

export type AuthSession = {
  token: string;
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

/** Derived from the expiry date — never stored, always computed. */
export type FreshnessStatus = 'fresh' | 'expiring' | 'expired';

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

/**
 * What happened to a piece of food.
 *
 * `removed` is a correction — the item should never have been in the list —
 * and is deliberately NOT counted as either saved or wasted. Counting a typo
 * as waste would make the numbers worse than the truth; counting it as saved
 * would make them better. Neither is honest.
 */
export type ActivityKind = 'added' | 'consumed' | 'discarded' | 'removed';

/**
 * One entry in the food log.
 *
 * Events are recorded rather than derived, because the item they describe is
 * often gone by the time the figures are drawn — you cannot count what you
 * threw away by looking at what is left in the fridge.
 */
export type ActivityEvent = {
  id: string;
  userId: string;
  itemId: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  /** What the item cost, where it was recorded. Absent is not zero. */
  price?: number;
  kind: ActivityKind;
  at: string;
};

export type ListingKind = 'donation' | 'sale';

/** How the claimant gets the food. Set by whoever listed it. */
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
  /** How much is still bookable. This is what "left" means on every screen. */
  remainingQuantity: number;
  unit: string;
  kind: ListingKind;
  /** Per unit. Always 0 when kind is 'donation'. */
  price: number;
  /** What it would normally sell for — drives the "x% off" badge. */
  originalPrice?: number;
  /** Where the food is. Indexed as 2dsphere on the real backend. */
  location: Coordinates;
  /** Human-readable area name, shown instead of a full address. */
  area: string;
  fulfilment: Fulfilment;
  /** Collection deadline — after this the listing is no use to anyone. */
  availableUntil: string;
  imageUrl?: string;
  status: ListingStatus;
  createdAt: string;
};

export type Coordinates = { lat: number; lng: number };

/**
 * A listing with the viewer's distance worked out.
 *
 * Distance is never stored on the listing itself — it depends entirely on
 * who is looking. The backend adds it per request via $geoNear; demo mode
 * adds it with the same maths in `utils/geo.ts`.
 */
export type NearbyListing = Listing & { distanceKm: number };

export type ClaimStatus = 'pending' | 'accepted' | 'collected' | 'cancelled' | 'rejected';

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
  /** Price × quantity. 0 for a donation, and shown as "Free", not "₹0". */
  total: number;
  status: ClaimStatus;
  availableUntil: string;
  createdAt: string;
  /** Set when the status last changed, so the tracker can show when. */
  updatedAt: string;
};

export type NotificationKind = 'expiry' | 'ai' | 'donation' | 'marketplace' | 'system';

export type AppNotification = {
  id: string;
  userId: string;
  kind: NotificationKind;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
};

/** Shape every API failure is normalised to, so screens handle one thing. */
export type ApiError = {
  message: string;
  /** Present when a specific form field caused the failure. */
  field?: string;
  status?: number;
};

/* ---------------------------- Scanning ---------------------------- */

/** What a barcode lookup returns when the product is known. */
export type ScannedProduct = {
  barcode: string;
  name: string;
  brand?: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  /** Typical shelf life, used to suggest an expiry date the user can change. */
  suggestedShelfLifeDays: number;
  imageUrl?: string;
};

/**
 * One line detected by receipt OCR or photo recognition.
 *
 * `confidence` is carried through to the UI on purpose: detection is never
 * treated as fact, and the user confirms every row before it is saved.
 */
export type DetectedItem = {
  id: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  suggestedShelfLifeDays: number;
  confidence: number;
  /** Set by the review screen — unticked rows are not saved. */
  selected: boolean;
};
