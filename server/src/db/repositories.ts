import type {
  AccountType,
  ClaimReview,
  PublicReview,
  Rating,
  BusinessProfile,
  ActivityEvent,
  Claim,
  ClaimStatus,
  Coordinates,
  FoodItem,
  Listing,
  NearbyListing,
  PublicBusiness,
  StoredUser,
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

/** What a fresh sign-up may overwrite on an account nobody has proved yet. */
export type UnverifiedSignUp = Pick<
  StoredUser,
  'name' | 'passwordHash' | 'phone' | 'accountType' | 'businessName' | 'registrationId' | 'language' | 'verificationStatus'
>;

export type UserRepository = {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  create(input: NewUser): Promise<StoredUser>;
  update(id: string, patch: UserPatch): Promise<StoredUser | null>;
  /**
   * Someone signs up again with an address that was never verified. Only an
   * unverified account may be overwritten — guarded in the same update, so a
   * sign-up racing the real owner's verification cannot replace their
   * password. Null if the account is verified (or gone).
   */
  replaceUnverified(id: string, input: UnverifiedSignUp): Promise<StoredUser | null>;
  markEmailVerified(id: string): Promise<StoredUser | null>;
  /** Sets a new password, marks the email verified (the reset code proved
   *  it) and bumps `tokenVersion`, which signs out every access token. */
  setPassword(id: string, passwordHash: string): Promise<StoredUser | null>;
  /** Signs out every access token of this account. */
  bumpTokenVersion(id: string): Promise<StoredUser | null>;
  /**
   * Google has proved this address. If the account was unverified, someone
   * else may have chosen its password: clear it and bump `tokenVersion`, in
   * one update guarded on "still unverified".
   */
  verifyViaGoogle(id: string): Promise<StoredUser | null>;
  /** Only `services/admin.ts` (the admin:grant script) calls this. */
  setAdmin(id: string, isAdmin: boolean): Promise<StoredUser | null>;
  /**
   * A business or NGO sends its details for checking. Guarded in the same
   * update: only from "unverified" or "rejected", so a pending or verified
   * account can never be pushed back into the queue with new details.
   * Null if the guard did not match.
   */
  submitVerification(id: string, input: VerificationSubmission): Promise<StoredUser | null>;
  /**
   * An admin's decision. Guarded on "pending" in the same update: two admins
   * deciding at once, or a decision on an account that was never submitted,
   * changes nothing (null).
   */
  decideVerification(id: string, decision: VerificationDecision): Promise<StoredUser | null>;
  /** The admin queue: pending accounts, oldest submission first. */
  listPendingVerification(limit: number): Promise<StoredUser[]>;
  /**
   * Account deletion: the record stays (orders refer to it) but holds nothing
   * personal any more: no name, email, phone, password, business details or
   * verification data, and every token stops working. It can never sign in.
   */
  erase(id: string, nowIso: string): Promise<StoredUser | null>;
};

export type VerificationSubmission = Pick<StoredUser, 'verificationDocKey' | 'verificationDocType'> & {
  fssaiNumber?: string;
  registrationId?: string;
  registrationKind?: StoredUser['registrationKind'];
  submittedAt: string;
};

export type VerificationDecision =
  | { status: 'verified'; at: string }
  | { status: 'rejected'; note: string };

export type CodePurpose = 'verify_email' | 'reset_password';

/** A 6-digit code sent by email. Only its keyed hash is stored. */
export type OneTimeCode = {
  id: string;
  userId: string;
  purpose: CodePurpose;
  codeHash: string;
  attempts: number;
  expiresAt: string;
  consumedAt?: string;
  createdAt: string;
};

export type CodeRepository = {
  /** Stores a new code and voids every earlier unused one for the same user
   *  and purpose, so only the newest email works. */
  issue(input: { userId: string; purpose: CodePurpose; codeHash: string; expiresAt: string; nowIso: string }): Promise<OneTimeCode>;
  /** How many codes this user was sent for this purpose since `sinceIso`. */
  countIssuedSince(userId: string, purpose: CodePurpose, sinceIso: string): Promise<number>;
  /**
   * ONE guarded update: adds an attempt to this user's live code — unused,
   * not expired, fewer than `maxAttempts` tries — and returns it. Null when
   * there is no code left to try. Counting before comparing means parallel
   * guesses can never get more than `maxAttempts` comparisons between them.
   */
  recordAttempt(userId: string, purpose: CodePurpose, nowIso: string, maxAttempts: number): Promise<OneTimeCode | null>;
  /** Guarded: true only for the one call that marks it used. */
  consume(userId: string, id: string, nowIso: string): Promise<boolean>;
};

/** One signed-in device. The refresh token itself is never stored. */
export type Session = {
  id: string;
  userId: string;
  refreshHash: string;
  /** The hash this session had before its last rotation — a refresh token
   *  presented after it was rotated away is being replayed. */
  previousHash?: string;
  userAgent?: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt?: string;
};

export type SessionRepository = {
  create(input: { userId: string; refreshHash: string; expiresAt: string; userAgent?: string; nowIso: string }): Promise<Session>;
  /**
   * Compare-and-swap rotation: only a live session whose current hash is
   * `oldHash` moves to `newHash`. Two requests with the same token cannot
   * both succeed. Null if nothing matched.
   */
  rotate(oldHash: string, newHash: string, nowIso: string, expiresAt: string): Promise<Session | null>;
  findByPreviousHash(hash: string): Promise<Session | null>;
  /** Revokes the session holding this refresh token (logout). */
  revokeByHash(hash: string, nowIso: string): Promise<void>;
  revoke(userId: string, id: string, nowIso: string): Promise<void>;
  revokeAllForUser(userId: string, nowIso: string): Promise<number>;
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
  create(owner: ListingOwner, input: NewListing & { pickupAddress?: string }): Promise<Listing>;
  /** The private pickup address, for copying onto an accepted claim only. */
  pickupAddress(id: string): Promise<string | null>;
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
  Pick<Claim, 'claimantPhone' | 'ownerPhone' | 'pickupLocation' | 'pickupAddress' | 'pickupCode' | 'collectedAt' | 'quantityKg' | 'refusal' | 'refusedAt'>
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
   * cancels open claims (pending or accepted, i.e. not yet collected) past
   * `expiresAt`, the pickup deadline: no-shows. Never call from a route.
   */
  expiredOpen(nowIso: string, limit?: number): Promise<Claim[]>;
  /** SYSTEM ONLY (reminders): accepted claims whose pickup closes before `untilIso`, not yet reminded. */
  dueReminders(nowIso: string, untilIso: string, limit?: number): Promise<Claim[]>;
  /** ONE guarded update: marks the reminder sent, only if it was not. Two sweeps never both send. */
  markReminded(id: string, nowIso: string): Promise<boolean>;
  /** Account deletion: this person's name and phone leave every order they are on, either side. */
  forgetParty(userId: string, placeholderName: string): Promise<void>;
  /**
   * ONE guarded update: the claimant's rating, only on their own collected
   * pickup and only if it has none yet. null otherwise (a second tap, someone else's claim).
   */
  review(id: string, claimantId: string, review: ClaimReview): Promise<Claim | null>;
  /** Average stars and how many, over this business's rated pickups. Summed by the database. */
  ratingFor(ownerId: string): Promise<Rating>;
  /** The newest rated pickups of this business, first names only. */
  recentReviews(ownerId: string, limit: number): Promise<PublicReview[]>;
};

/**
 * One device that asked to hear about food posted nearby (Web Push).
 * `location` is already rounded to about 1 km by the route: we never need,
 * so never keep, where someone is exactly.
 */
export type PushSubscriptionRecord = {
  id: string;
  userId: string;
  /** The push service's URL for this device: one of the known services only. */
  endpoint: string;
  keys: { p256dh: string; auth: string };
  location: Coordinates;
  radiusKm: number;
  donations: boolean;
  sales: boolean;
  vegOnly: boolean;
  /** Notifications about this person's own orders (every role). */
  orders: boolean;
  language: 'en' | 'hi';
  createdAt: string;
  lastSentAt?: string;
};

export type NewPushSubscription = Omit<PushSubscriptionRecord, 'id' | 'createdAt' | 'lastSentAt'>;

export type PushRepository = {
  /** Saves this device's settings; an endpoint seen before (even for another user) is replaced. */
  upsert(input: NewPushSubscription, nowIso: string): Promise<PushSubscriptionRecord>;
  /** Scoped to the user: guessing someone else's endpoint removes nothing. */
  remove(userId: string, endpoint: string): Promise<boolean>;
  listForUser(userId: string): Promise<PushSubscriptionRecord[]>;
  /** Devices within `maxKm` of the point, nearest first, with the distance (computed per call). */
  near(point: Coordinates, maxKm: number): Promise<(PushSubscriptionRecord & { distanceKm: number })[]>;
  /**
   * One guarded update: marks a send now, only if the last one was before
   * `notBeforeIso` (or never). Two listings at once cannot both pass.
   */
  claimSendSlot(id: string, nowIso: string, notBeforeIso: string): Promise<boolean>;
  /** The push service said this device is gone (404/410). */
  removeEndpoint(endpoint: string): Promise<void>;
  /** Every device of this person: logging out everywhere, or a password reset. */
  removeForUser(userId: string): Promise<void>;
};

/**
 * Daily counters for paid features (recipe ideas). `day` is an Indian calendar
 * day, YYYY-MM-DD. `take` is ONE guarded update: parallel requests never get
 * past the limit.
 */
export type UsageRepository = {
  /** Counts one use if fewer than `limit` were counted today. */
  take(key: string, day: string, limit: number): Promise<boolean>;
  /** Gives one back (never below 0): the request failed on our side. */
  giveBack(key: string, day: string): Promise<void>;
  used(key: string, day: string): Promise<number>;
};

/** Counts for the admin's overview. Nothing personal: numbers only. */
export type Overview = {
  accounts: { buyer: number; ngo: number; business: number };
  pendingVerifications: number;
  /** Active and still safe to eat now. */
  listingsLive: number;
  /** Collected since `sinceIso` (the start of today). */
  pickupsToday: number;
  /** Every collected serving, ever. */
  servingsRescued: number;
};

export type ImpactTotals = {
  kg: number;
  servings: number;
  pickups: number;
  verifiedDonors: number;
  verifiedNgos: number;
  /** kg per requested month, in the order asked. */
  byMonth: { month: string; kg: number }[];
};

/**
 * A calendar month as the caller counts it (India's), given by the instant it
 * starts. Months are consecutive: each runs until the next one's start, the
 * last one until now.
 */
export type MonthBucket = { month: string; fromIso: string };

export type StatsRepository = {
  /** SYSTEM ONLY (admin overview): deliberately not scoped to a user. Never call from a non-admin route. */
  overview(nowIso: string, sinceIso: string): Promise<Overview>;
  /**
   * Public impact (aggregated, nothing personal): everything ever collected,
   * kg in each of `months`, and how many donors and NGOs are verified (accounts not deleted).
   */
  impact(months: MonthBucket[]): Promise<ImpactTotals>;
  /** One person's collected pickups (either side): kg and servings since `sinceIso`, and ever. */
  personalImpact(userId: string, sinceIso: string): Promise<{ kgSince: number; kgEver: number; servingsEver: number; pickupsEver: number }>;
  /** SYSTEM ONLY (admin charts): when accounts were created, and pickups collected, since `sinceIso`. */
  recent(sinceIso: string): Promise<{ signups: string[]; pickups: { collectedAt: string; quantity: number }[] }>;
};

/** A business's profile without the server's bookkeeping (what a save writes). */
export type BusinessProfileInput = Omit<BusinessProfile, 'userId' | 'updatedAt'>;

export type BusinessRepository = {
  /** Writes this business's own profile (one per account). */
  save(userId: string, input: BusinessProfileInput, nowIso: string): Promise<BusinessProfile>;
  /** The owner's own profile, private fields included. */
  findOwn(userId: string): Promise<BusinessProfile | null>;
  /** Public view of one business, or null if it has no profile. Verification is the caller's to add. */
  findPublic(userId: string): Promise<PublicBusiness | null>;
  /**
   * Businesses with a profile within `radiusKm`, nearest first, each with
   * its distance (computed per call, never stored). `query` matches the name,
   * area or city, any case, as plain text.
   */
  search(viewer: Coordinates, radiusKm: number, query: string, limit: number): Promise<PublicBusiness[]>;
  /** Account deletion: the profile goes with the account. */
  remove(userId: string): Promise<void>;
};

export type Repositories = {
  users: UserRepository;
  businesses: BusinessRepository;
  codes: CodeRepository;
  sessions: SessionRepository;
  food: FoodRepository;
  activity: ActivityRepository;
  listings: ListingRepository;
  claims: ClaimRepository;
  push: PushRepository;
  stats: StatsRepository;
  usage: UsageRepository;
  /** What the server is actually running on, for the startup banner. */
  readonly kind: 'mongo' | 'memory';
};
