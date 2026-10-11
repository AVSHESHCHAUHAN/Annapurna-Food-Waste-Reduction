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

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  accountType: AccountType;
  avatarUrl?: string;
  businessName?: string;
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
  quantity: number;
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
  createdAt: string;
  updatedAt: string;
};

/** A user record as stored — the only place the password hash exists. */
export type StoredUser = User & { passwordHash: string | null };
