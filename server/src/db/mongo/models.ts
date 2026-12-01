import { MAX_COMMENT, MAX_NOTE, REFUSAL_REASONS } from '../../config/quality.js';
import mongoose, { Schema, model, type Model } from 'mongoose';
import type {
  AccountType,
  ActivityKind,
  FoodCategory,
  Fulfilment,
  ListingKind,
  ListingStatus,
  StorageLocation,
  VerificationStatus,
} from '../../types/index.js';
import { BUSINESS_FEATURES, BUSINESS_TYPES, CUISINES, FOOD_TAGS, ITEM_KINDS, OFFERS, PAYMENT_OPTIONS } from '../../types/index.js';

/**
 * The collections.
 *
 * Two conventions the app depends on, applied through `toJSON` on every
 * schema: records come back with `id` rather than `_id`, and no `__v`. The
 * client destructures `id` everywhere, so a model that forgets this produces
 * a screen full of undefined keys rather than an obvious error.
 */
const toJSON = {
  virtuals: true,
  versionKey: false,
  transform(_doc: unknown, ret: Record<string, unknown>) {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

const ACCOUNT_TYPES: AccountType[] = ['buyer', 'business', 'ngo'];
const CATEGORIES: FoodCategory[] = [
  'fruits',
  'vegetables',
  'dairy',
  'grains',
  'snacks',
  'beverages',
  'frozen',
  'other',
];
const STORAGE: StorageLocation[] = ['fridge', 'freezer', 'pantry', 'counter'];
const ACTIVITY_KINDS: ActivityKind[] = ['added', 'consumed', 'discarded', 'removed'];
const LISTING_KINDS: ListingKind[] = ['donation', 'sale'];
const FULFILMENTS: Fulfilment[] = ['pickup', 'delivery', 'both'];
const LISTING_STATUSES: ListingStatus[] = ['active', 'reserved', 'collected', 'expired'];
const VERIFICATION: VerificationStatus[] = ['unverified', 'pending', 'verified', 'rejected'];

/* -------------------------------- Users -------------------------------- */

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    // Null for accounts created through Google, which have no password to
    // hash. A missing hash must never be treated as "any password matches".
    passwordHash: { type: String, default: null },
    phone: { type: String, trim: true },
    accountType: { type: String, enum: ACCOUNT_TYPES, required: true },
    avatarUrl: String,
    businessName: { type: String, trim: true },
    registrationId: { type: String, trim: true },

    // Trust layer. Set by the server only — no route lets a user write these
    // about themselves.
    verificationStatus: { type: String, enum: VERIFICATION, required: true },
    fssaiNumber: { type: String, trim: true, match: /^\d{14}$/ },
    verificationNote: String,
    verifiedAt: String,
    verificationDocKey: String,
    registrationKind: { type: String, enum: ['darpan', 'trust', 'society', 'section8'] },
    verificationDocType: { type: String, enum: ['application/pdf', 'image/jpeg', 'image/png'] },
    verificationSubmittedAt: String,
    isAdmin: { type: Boolean, default: false },
    pushTokens: { type: [String], default: [] },

    // Accounts (phase 1). A record from before these fields reads as
    // unverified, English, version 0 — see toUser().
    emailVerified: { type: Boolean, default: false },
    language: { type: String, enum: ['en', 'hi'], default: 'en' },
    tokenVersion: { type: Number, default: 0, min: 0 },
    /** Set when the person deleted their account; everything personal is gone. */
    deletedAt: String,
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON }
);

// The admin verification queue asks for exactly this.
userSchema.index({ verificationStatus: 1, accountType: 1 });
// Oldest submission first, for the same queue.
userSchema.index({ verificationStatus: 1, verificationSubmittedAt: 1 });

/* ------------------------------ Food items ------------------------------ */

const foodSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, trim: true },
    purchaseDate: { type: String, required: true },
    expiryDate: { type: String, required: true },
    storageLocation: { type: String, enum: STORAGE, required: true },
    price: Number,
    imageUrl: String,
    barcode: String,
    notes: String,
    // Freshness is NOT stored. It is computed from expiryDate every time it
    // is shown, because a status written into a row is wrong the next
    // morning. `consumed` is different: it records something the user did.
    consumed: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON }
);

// The inventory screen sorts by expiry within a user, and the expiry alert
// asks for exactly this. One compound index serves both.
foodSchema.index({ userId: 1, expiryDate: 1 });

/* ------------------------------- Activity ------------------------------- */

const activitySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Not a ref: the item is usually deleted by the time this matters. That
    // is the whole point of the log — you cannot count what you threw away
    // by looking at what is left in the fridge.
    itemId: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: { type: Number, required: true },
    unit: { type: String, required: true },
    price: Number,
    kind: { type: String, enum: ACTIVITY_KINDS, required: true, index: true },
    at: { type: String, required: true },
  },
  { versionKey: false, toJSON }
);

activitySchema.index({ userId: 1, at: -1 });

/* ------------------------------- Listings ------------------------------- */

const listingSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ownerName: { type: String, required: true },
    ownerType: { type: String, enum: ACCOUNT_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    description: String,
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: { type: Number, required: true, min: 0 },
    // Separate from `quantity` on purpose: `quantity` is what was listed,
    // this is what is left. Only ever changed by an atomic conditional $inc
    // — see `reserve` in index.ts. Never read-modify-write it.
    remainingQuantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true },
    kind: { type: String, enum: LISTING_KINDS, required: true },
    price: { type: Number, required: true, min: 0 },
    originalPrice: Number,

    /**
     * GeoJSON, because that is what a 2dsphere index requires — and note the
     * order: [longitude, latitude], which is the reverse of how everyone
     * says it out loud. The API speaks {lat, lng} and converts at this
     * boundary, so the mistake can only be made in one place.
     */
    location: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: (v: number[]) =>
            v.length === 2 &&
            typeof v[0] === 'number' &&
            typeof v[1] === 'number' &&
            v[0] >= -180 &&
            v[0] <= 180 &&
            v[1] >= -90 &&
            v[1] <= 90,
          message: 'location.coordinates must be [longitude, latitude]',
        },
      },
    },

    area: { type: String, required: true, trim: true },
    fulfilment: { type: String, enum: FULFILMENTS, required: true },
    availableUntil: { type: String, required: true, index: true },
    imageUrl: String,
    status: { type: String, enum: LISTING_STATUSES, default: 'active', index: true },
    foodType: { type: String, enum: ['veg', 'egg', 'nonveg'] },
    allergens: { type: [String], default: undefined },
    tags: { type: [String], enum: FOOD_TAGS, default: undefined },
    offer: { type: String, enum: OFFERS },
    offerNote: { type: String, maxlength: 60 },
    itemKind: { type: String, enum: ITEM_KINDS },
    bestBefore: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    weightKg: { type: Number, min: 0 },
    portionSize: { type: Number, min: 0 },
    temperature: { type: String, enum: ['hot', 'chilled', 'room'] },
    packed: Boolean,
    cookedAt: String,
    pickupUntil: String,
    photos: { type: [String], default: undefined },
    // Private: copied onto a claim when it is accepted, never returned with
    // the listing (toListing does not map it).
    pickupAddress: String,
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON }
);

// This is what makes "within 11 km, nearest first" a database query instead
// of loading every listing in the country and measuring them in Node.
listingSchema.index({ location: '2dsphere' });
listingSchema.index({ status: 1, availableUntil: 1 });

/* -------------------------------- Claims -------------------------------- */

const claimSchema = new Schema(
  {
    listingId: { type: Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    listingTitle: { type: String, required: true },
    listingKind: { type: String, enum: LISTING_KINDS, required: true },
    claimantId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    claimantName: { type: String, required: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ownerName: { type: String, required: true },
    area: { type: String, required: true },
    fulfilment: { type: String, enum: FULFILMENTS, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit: { type: String, required: true },
    portionSize: { type: Number, min: 0 },
    total: { type: Number, required: true, min: 0 },
    originalTotal: { type: Number, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'collected', 'cancelled', 'rejected', 'refused'],
      default: 'pending',
      index: true,
    },
    availableUntil: { type: String, required: true },
    expiresAt: { type: String, required: true },

    /**
     * True while the claim is pending or accepted. Exists only for the
     * partial unique index below, and is written in the SAME update that
     * changes `status`, so the two cannot disagree. It is a boolean rather
     * than `status: { $in: [...] }` in the index filter because older
     * MongoDB and Cosmos only promise equality there.
     */
    open: { type: Boolean, required: true, default: true },

    // Copied in on acceptance, never before. Plain {lat, lng}, not GeoJSON:
    // nothing queries by it, so it does not need the [lng, lat] trap.
    claimantPhone: String,
    ownerPhone: String,
    pickupLocation: { _id: false, lat: Number, lng: Number },
    pickupAddress: String,
    pickupCode: { type: String, match: /^\d{4}$/ },
    photo: String,
    pickupUntil: String,
    collectedAt: String,
    remindedAt: { type: String, default: null },
    quantityKg: { type: Number, min: 0 },
    // Refused at pickup by the claimant (status 'refused').
    refusal: { _id: false, reason: { type: String, enum: REFUSAL_REASONS }, note: { type: String, maxlength: MAX_NOTE } },
    refusedAt: String,
    // The claimant's rating of a collected pickup: written once (claims.review).
    review: { _id: false, stars: { type: Number, min: 1, max: 5 }, comment: { type: String, maxlength: MAX_COMMENT }, at: String },
  },
  { timestamps: true, toJSON }
);
// A business's rating is summed over its rated pickups.
claimSchema.index({ ownerId: 1, 'review.at': -1 });

// Second line of defence after the UI: one open claim per person per
// listing, enforced by the database, so two taps cannot make two claims.
claimSchema.index(
  { listingId: 1, claimantId: 1 },
  { unique: true, partialFilterExpression: { open: true }, name: 'one_open_claim_per_listing' }
);
claimSchema.index({ ownerId: 1, status: 1 });
// The sweeper's query: pending claims past their hold.
claimSchema.index({ status: 1, expiresAt: 1 });

/**
 * Reuse the compiled model if there is one.
 *
 * `tsx watch` re-imports this file on every save, and calling `model()` twice
 * with the same name throws.
 *
 * These are deliberately not parameterised with `InferSchemaType`. Mongoose's
 * generics over a schema this size make `tsc` take minutes, and they buy
 * nothing here: the schema enforces shape at runtime, and every read goes
 * through an explicit mapper in `index.ts` that produces the exact type the
 * app expects. That mapper is where the type safety that matters lives.
 */
/**
 * One-time codes sent by email. Only an HMAC of the code is stored.
 * Expiry is checked in every query (`expiresAt > now`); old rows are cleared
 * by a sweeper later, never by a TTL index.
 */
const codeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: ['verify_email', 'reset_password'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    expiresAt: { type: String, required: true },
    consumedAt: { type: String, default: null },
    createdAt: { type: String, required: true },
  },
  { toJSON }
);

// recordAttempt / issue / countIssuedSince all start from these two fields.
codeSchema.index({ userId: 1, purpose: 1, createdAt: -1 });

/** One signed-in device. Only a hash of the refresh token is stored. */
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    refreshHash: { type: String, required: true, unique: true },
    previousHash: { type: String, default: null, index: true },
    userAgent: { type: String, maxlength: 200 },
    createdAt: { type: String, required: true },
    lastUsedAt: { type: String, required: true },
    expiresAt: { type: String, required: true },
    revokedAt: { type: String, default: null },
  },
  { toJSON }
);

/* -------------------------- Push subscriptions -------------------------- */

/**
 * One device that wants to hear about food posted nearby (Web Push). The
 * point is stored already rounded to about 1 km; [longitude, latitude] as
 * for listings, converted only in toGeoPoint/fromGeoPoint.
 */
const pushSubscriptionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true, maxlength: 1000 },
    keys: {
      p256dh: { type: String, required: true, maxlength: 200 },
      auth: { type: String, required: true, maxlength: 100 },
    },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: (v: number[]) => v.length === 2 && v[0]! >= -180 && v[0]! <= 180 && v[1]! >= -90 && v[1]! <= 90,
          message: 'location.coordinates must be [longitude, latitude]',
        },
      },
    },
    radiusKm: { type: Number, required: true, enum: [3, 5, 8, 11, 14] },
    donations: { type: Boolean, required: true },
    sales: { type: Boolean, required: true },
    vegOnly: { type: Boolean, required: true },
    orders: { type: Boolean, default: true },
    language: { type: String, enum: ['en', 'hi'], required: true },
    createdAt: { type: String, required: true },
    lastSentAt: { type: String, default: null },
  },
  { toJSON }
);
pushSubscriptionSchema.index({ location: '2dsphere' });

/* ------------------------------ Daily usage ------------------------------ */

/**
 * One counter per key per Indian day (recipe ideas: per person, and one for
 * the whole server). The unique index is what makes `take` safe: when the
 * guarded update finds no row under the limit, its upsert collides with the
 * existing row instead of making a second one.
 */
const usageSchema = new Schema(
  {
    key: { type: String, required: true, maxlength: 100 },
    day: { type: String, required: true, maxlength: 10 },
    count: { type: Number, required: true, min: 0 },
  },
  { toJSON }
);
usageSchema.index({ key: 1, day: 1 }, { unique: true });

/* --------------------------- Business profiles --------------------------- */

/**
 * One per business account: its details for buyers and NGOs (public parts)
 * and for admins (address, phone, GSTIN). The point is [longitude, latitude],
 * converted only in toGeoPoint/fromGeoPoint.
 */
const dayHours = new Schema({ closed: { type: Boolean, required: true }, open: String, close: String }, { _id: false });
const businessProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: BUSINESS_TYPES, required: true },
    cuisines: { type: [String], enum: CUISINES, default: [] },
    address: { type: String, required: true, maxlength: 300 },
    landmark: { type: String, maxlength: 120 },
    area: { type: String, required: true, maxlength: 80 },
    city: { type: String, required: true, maxlength: 60 },
    state: { type: String, required: true, maxlength: 60 },
    pin: { type: String, required: true, match: /^[1-9][0-9]{5}$/ },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: {
        type: [Number],
        required: true,
        validate: {
          validator: (v: number[]) => v.length === 2 && v[0]! >= -180 && v[0]! <= 180 && v[1]! >= -90 && v[1]! <= 90,
          message: 'location.coordinates must be [longitude, latitude]',
        },
      },
    },
    hours: { mon: dayHours, tue: dayHours, wed: dayHours, thu: dayHours, fri: dayHours, sat: dayHours, sun: dayHours },
    holidays: { type: String, maxlength: 200 },
    phone: { type: String, required: true, match: /^[6-9][0-9]{9}$/ },
    whatsapp: { type: String, match: /^[6-9][0-9]{9}$/ },
    gstin: { type: String, match: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/ },
    features: { type: [String], enum: BUSINESS_FEATURES, default: [] },
    payments: { type: [String], enum: PAYMENT_OPTIONS, default: [] },
    zomatoUrl: { type: String, maxlength: 300 },
    swiggyUrl: { type: String, maxlength: 300 },
    updatedAt: { type: String, required: true },
  },
  { toJSON }
);
// "Restaurants near me" is a database query, as for listings.
businessProfileSchema.index({ location: '2dsphere' });

function compile(name: string, schema: Schema): Model<Record<string, unknown>> {
  return (
    (mongoose.models[name] as Model<Record<string, unknown>> | undefined) ??
    (model(name, schema) as unknown as Model<Record<string, unknown>>)
  );
}

export const UserModel = compile('User', userSchema);
export const FoodModel = compile('FoodItem', foodSchema);
export const ActivityModel = compile('Activity', activitySchema);
export const ListingModel = compile('Listing', listingSchema);
export const ClaimModel = compile('Claim', claimSchema);
export const CodeModel = compile('Code', codeSchema);
export const SessionModel = compile('Session', sessionSchema);
export const PushSubscriptionModel = compile('PushSubscription', pushSubscriptionSchema);
export const BusinessProfileModel = compile('BusinessProfile', businessProfileSchema);
export const UsageModel = compile('Usage', usageSchema);
