import mongoose, { Schema, model, type Model } from 'mongoose';
import type {
  AccountType,
  ActivityKind,
  FoodCategory,
  Fulfilment,
  ListingKind,
  ListingStatus,
  StorageLocation,
} from '../../types/index.js';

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

const ACCOUNT_TYPES: AccountType[] = ['consumer', 'business', 'ngo'];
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
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON }
);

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
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON }
);

// This is what makes "within 11 km, nearest first" a database query instead
// of loading every listing in the country and measuring them in Node.
listingSchema.index({ location: '2dsphere' });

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
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'collected', 'cancelled', 'rejected'],
      default: 'pending',
      index: true,
    },
    availableUntil: { type: String, required: true },
  },
  { timestamps: true, toJSON }
);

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
