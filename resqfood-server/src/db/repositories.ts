import type {
  AccountType,
  ActivityEvent,
  Claim,
  ClaimStatus,
  Coordinates,
  FoodItem,
  Listing,
  NearbyListing,
  StoredUser,
  VerificationStatus,
} from '../types/index.js';

/**
 * What the services need from storage, and nothing more.
 *
 * There are two implementations: Mongoose for real deployments, and an
 * in-memory one so `npm run dev` works before anyone has an Atlas cluster —
 * and so the routes can be tested without a database running.
 *
 * The seam is deliberately narrow. These are the queries the app actually
 * makes, not a generic ORM surface, which keeps the Mongo adapter small
 * enough to read in one sitting and the memory one honest rather than a
 * half-built database of its own.
 */

export type NewUser = Omit<StoredUser, 'id' | 'createdAt'>;
export type UserPatch = Partial<Pick<StoredUser, 'name' | 'phone' | 'businessName' | 'registrationId' | 'avatarUrl'>>;

export type UserRepository = {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  create(input: NewUser): Promise<StoredUser>;
  update(id: string, patch: UserPatch): Promise<StoredUser | null>;
  /** Admin-only decision on a business or NGO. Never reachable from a
   *  user's own profile patch. `verifiedAt` is set when approved. */
  setVerification(id: string, status: VerificationStatus, note?: string): Promise<StoredUser | null>;
};

export type NewFoodItem = Omit<FoodItem, 'id' | 'userId' | 'createdAt' | 'consumed'>;
export type FoodItemPatch = Partial<Omit<FoodItem, 'id' | 'userId' | 'createdAt'>>;

export type FoodRepository = {
  /** Everything for this user, newest first. Consumed items included — the
   *  impact figures are computed from them. */
  listFor(userId: string): Promise<FoodItem[]>;
  findById(userId: string, id: string): Promise<FoodItem | null>;
  create(userId: string, input: NewFoodItem): Promise<FoodItem>;
  update(userId: string, id: string, patch: FoodItemPatch): Promise<FoodItem | null>;
  remove(userId: string, id: string): Promise<FoodItem | null>;
};

export type ActivityRepository = {
  listFor(userId: string, limit?: number): Promise<ActivityEvent[]>;
  record(event: Omit<ActivityEvent, 'id'>): Promise<ActivityEvent>;
  /** Undoes a "marked as used", so correcting a mis-tap takes the saved
   *  figure back down with it. */
  removeLastConsumed(userId: string, itemId: string): Promise<void>;
};

export type NewListing = Omit<
  Listing,
  'id' | 'ownerId' | 'ownerName' | 'ownerType' | 'status' | 'createdAt' | 'remainingQuantity'
>;

export type ListingOwner = { id: string; name: string; accountType: AccountType };

export type ListingRepository = {
  /**
   * Active, bookable listings within `radiusKm` of the viewer, nearest
   * first, each with the viewer's distance. Distance is computed here, per
   * call, and never written back.
   */
  nearby(viewer: Coordinates, radiusKm: number, nowIso: string, limit?: number): Promise<NearbyListing[]>;
  /** Listings are public by design; anything private lives on the claim. */
  findById(id: string): Promise<Listing | null>;
  listByOwner(ownerId: string): Promise<Listing[]>;
  /** `remainingQuantity` starts equal to `quantity`; status starts active. */
  create(owner: ListingOwner, input: NewListing): Promise<Listing>;
  removeForOwner(ownerId: string, id: string): Promise<Listing | null>;
  /**
   * Takes `quantity` off the listing in one atomic conditional update, or
   * returns null if it is no longer active, has expired, or has fewer than
   * that left. Two callers racing for the last plates: exactly one wins.
   * Flips the listing to `reserved` once it reaches zero.
   */
  reserve(id: string, quantity: number, nowIso: string): Promise<Listing | null>;
  /**
   * Gives stock back. The CALLER guarantees this runs once — by winning the
   * claim's own atomic status change first. Reopens a `reserved` listing;
   * never revives one that was collected or expired.
   */
  release(id: string, quantity: number): Promise<void>;
};

/** A claim as it is first written. Always starts `pending`. */
export type NewClaim = Omit<
  Claim,
  | 'id'
  | 'status'
  | 'createdAt'
  | 'updatedAt'
  | 'claimantPhone'
  | 'ownerPhone'
  | 'pickupLocation'
  | 'pickupAddress'
  | 'pickupCode'
  | 'collectedAt'
>;

/** Who may make a transition and from which states. Every field given must
 *  match, in the same atomic update that changes the status. */
export type ClaimGuard = {
  from: ClaimStatus[];
  ownerId?: string;
  claimantId?: string;
  pickupCode?: string;
};

export type ClaimTransition = { status: ClaimStatus } & Partial<
  Pick<Claim, 'claimantPhone' | 'ownerPhone' | 'pickupLocation' | 'pickupAddress' | 'pickupCode' | 'collectedAt'>
>;

/** Thrown by `claims.create` when this person already has an open claim on
 *  this listing — the unique index, not a pre-check, decides. */
export const DUPLICATE_OPEN_CLAIM = 'You already have an open request for this listing.';

export type ClaimRepository = {
  /** Throws ApiError 409 (DUPLICATE_OPEN_CLAIM) on a second open claim. */
  create(input: NewClaim): Promise<Claim>;
  /** Only if `userId` is the claimant or the owner. */
  findFor(userId: string, id: string): Promise<Claim | null>;
  /** Both sides: claims I made and claims on my listings. Newest first. */
  listFor(userId: string): Promise<Claim[]>;
  /**
   * The only way a status changes. Returns null if the guard did not match
   * — wrong person, wrong code, or already moved on — so a double tap can
   * never apply a transition twice.
   */
  transition(id: string, guard: ClaimGuard, patch: ClaimTransition): Promise<Claim | null>;
  /**
   * SYSTEM ONLY — deliberately not scoped to a user. For the sweeper that
   * cancels pending claims past `expiresAt`. Never call from a route.
   */
  expiredPending(nowIso: string, limit?: number): Promise<Claim[]>;
};

export type Repositories = {
  users: UserRepository;
  food: FoodRepository;
  activity: ActivityRepository;
  listings: ListingRepository;
  claims: ClaimRepository;
  /** What the server is actually running on, for the startup banner. */
  readonly kind: 'mongo' | 'memory';
};
