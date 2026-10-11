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

export type AccountType = 'consumer' | 'business' | 'ngo';

/**
 * Whether we have checked that a business or NGO is who it says it is.
 *
 * A household has nothing to verify, so it starts `verified`. A business or
 * NGO starts `unverified` and cannot list food until an admin approves it.
 */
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
  verificationDocUrl?: string;
  isAdmin?: boolean;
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
};

/** Distance belongs to the viewer, not the listing — added per request. */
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
  total: number;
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
};

/**
 * A user record as stored — the only place the password hash exists.
 * Push tokens live here too: they are device addresses, not profile data,
 * and nothing sends them back to the app.
 */
export type StoredUser = User & { passwordHash: string | null; pushTokens: string[] };
