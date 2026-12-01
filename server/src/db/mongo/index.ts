import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { ActivityModel, BusinessProfileModel, ClaimModel, CodeModel, FoodModel, ListingModel, PushSubscriptionModel, SessionModel, UsageModel, UserModel } from './models.js';
import { publicBusiness } from '../../utils/business.js';
import { publicReview } from '../../utils/reviews.js';
import {
  DUPLICATE_OPEN_CLAIM,
  type ActivityRepository,
  type BusinessProfileInput,
  type BusinessRepository,
  type ClaimRepository,
  type CodePurpose,
  type CodeRepository,
  type FoodRepository,
  type OneTimeCode,
  type Session,
  type SessionRepository,
  type ListingRepository,
  type PushRepository,
  type PushSubscriptionRecord,
  type MonthBucket,
  type StatsRepository,
  type UsageRepository,
  type Repositories,
  type UserRepository,
} from '../repositories.js';
import type {
  AccountType,
  ClaimReview,
  ActivityEvent,
  BusinessProfile,
  Claim,
  ClaimStatus,
  Coordinates,
  FoodItem,
  Listing,
  NearbyListing,
  StoredUser,
} from '../../types/index.js';
import { ERASED_NAME, erasedEmail, LEGACY_BUYER, WEEKDAYS } from '../../types/index.js';
import { KG_PER_MEAL } from '../../config/impact.js';
import { ApiError } from '../../utils/errors.js';
import { defaultVerificationStatus } from '../../utils/accounts.js';

/**
 * The Mongoose implementation.
 *
 * Every method returns plain objects shaped exactly like the in-memory
 * version returns, so a route cannot behave differently depending on which
 * store is behind it. `.lean()` plus an explicit mapper rather than
 * `toJSON()` — lean documents skip the schema transform, and relying on a
 * transform that does not run is how `_id` ends up in a response.
 */

/** Azure Cosmos DB / DocumentDB, which rejects retryable writes. */
export function isCosmos(uri: string): boolean {
  return /\.cosmos\.azure\.com|\.mongocluster\.cosmos/i.test(uri);
}

/**
 * The one place a connection is opened — the server, the seed import, the
 * check script and the Mongo test run all come through here, so they cannot
 * disagree about options.
 *
 * - `dbName`: Azure's connection string has no database in its path, and
 *   without this Mongoose silently uses "test".
 * - `retryWrites: false` on Azure: its own connection string sets it, and a
 *   string copied without it fails on the first write.
 */
export async function connectMongo(uri: string = env.mongodbUri, dbName: string = env.mongodbDb): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    dbName,
    // Indexes are built by ensureIndexes(), which waits and fails loudly.
    // Mongoose's own automatic build runs in the background and swallows
    // its errors, so a missing unique index would go unnoticed.
    autoIndex: false,
    ...(isCosmos(uri) ? { retryWrites: false } : {}),
    // Fail fast rather than queueing writes against a server that is not
    // there — a request that hangs for thirty seconds is worse than one that
    // returns an error the app can show.
    serverSelectionTimeoutMS: 8000,
  });
}

/** Every model. The server, the seed import and the checks all use this list. */
export const ALL_MODELS = [UserModel, FoodModel, ActivityModel, ListingModel, ClaimModel, CodeModel, SessionModel, PushSubscriptionModel, BusinessProfileModel, UsageModel];

/** The slice of a Mongoose model ensureIndexes needs, so tests can pass fakes. */
export type Indexable = {
  createCollection(): Promise<unknown>;
  createIndexes(): Promise<unknown>;
  collection: { collectionName: string };
};

/**
 * Creates every missing collection and index, and throws if one cannot be
 * made. The server runs this before it accepts a request: booking and sign-up
 * rely on unique indexes (one open claim per person per listing, one account
 * per email), so a server without them must not start. Indexes that already
 * exist are left alone, so this is safe on every start.
 *
 * Indexes come before data (Cosmos only allows a unique index on an empty
 * collection), which is why a fresh database gets them at first start.
 */
export async function ensureIndexes(models: readonly Indexable[] = ALL_MODELS): Promise<void> {
  for (const Model of models) {
    await Model.createCollection().catch(() => {}); // already exists: fine
    try {
      await Model.createIndexes();
    } catch (err) {
      throw new Error(
        `Indexes on "${Model.collection.collectionName}" could not be created: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}

export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}

type Lean = Record<string, unknown> & { _id: unknown };

const id = (value: unknown): string => String(value);

/** Drops keys whose value is null or undefined, so optional fields are
 *  absent rather than present-and-null, which is what the app's types say. */
function compact<T extends Record<string, unknown>>(input: T): T {
  const out = {} as Record<string, unknown>;
  for (const [key, value] of Object.entries(input)) {
    if (value !== null && value !== undefined) out[key] = value;
  }
  return out as T;
}

function toUser(doc: Lean): StoredUser {
  return compact({
    id: id(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    // The first app stored buyers as 'consumer'.
    accountType: doc.accountType === LEGACY_BUYER ? 'buyer' : doc.accountType,
    avatarUrl: doc.avatarUrl,
    businessName: doc.businessName,
    registrationId: doc.registrationId,
    // A record from before the trust layer has no status; read it as where a
    // new account of that type would start, never as verified-by-omission.
    verificationStatus:
      doc.verificationStatus ??
      defaultVerificationStatus((doc.accountType === LEGACY_BUYER ? 'buyer' : doc.accountType) as AccountType),
    fssaiNumber: doc.fssaiNumber,
    verificationNote: doc.verificationNote,
    verifiedAt: doc.verifiedAt,
    verificationDocKey: doc.verificationDocKey,
    registrationKind: doc.registrationKind,
    verificationDocType: doc.verificationDocType,
    verificationSubmittedAt: doc.verificationSubmittedAt,
    isAdmin: doc.isAdmin === true ? true : undefined,
    pushTokens: Array.isArray(doc.pushTokens) ? (doc.pushTokens as unknown[]).map(String) : [],
    createdAt: new Date(doc.createdAt as string).toISOString(),
    // Explicitly kept as null rather than dropped: a Google account has no
    // password, and the difference between "no password" and "field missing"
    // is the difference between a safe sign-in check and a broken one.
    passwordHash: (doc.passwordHash as string | null) ?? null,
    // A record from before phase 1 has none of these: it reads as unverified
    // (must prove the address before signing in), English, version 0.
    emailVerified: doc.emailVerified === true,
    language: doc.language === 'hi' ? 'hi' : 'en',
    tokenVersion: Number.isInteger(doc.tokenVersion) ? (doc.tokenVersion as number) : 0,
  } as unknown as StoredUser);
}

function toCode(doc: Lean): OneTimeCode {
  return compact({
    id: id(doc._id),
    userId: id(doc.userId),
    purpose: doc.purpose as CodePurpose,
    codeHash: String(doc.codeHash),
    attempts: Number(doc.attempts ?? 0),
    expiresAt: String(doc.expiresAt),
    consumedAt: (doc.consumedAt as string | null) ?? undefined,
    createdAt: String(doc.createdAt),
  } as unknown as OneTimeCode);
}

function toSession(doc: Lean): Session {
  return compact({
    id: id(doc._id),
    userId: id(doc.userId),
    refreshHash: String(doc.refreshHash),
    previousHash: (doc.previousHash as string | null) ?? undefined,
    userAgent: doc.userAgent as string | undefined,
    createdAt: String(doc.createdAt),
    lastUsedAt: String(doc.lastUsedAt),
    expiresAt: String(doc.expiresAt),
    revokedAt: (doc.revokedAt as string | null) ?? undefined,
  } as unknown as Session);
}

function toFood(doc: Lean): FoodItem {
  return compact({
    id: id(doc._id),
    userId: id(doc.userId),
    name: doc.name,
    category: doc.category,
    quantity: doc.quantity,
    unit: doc.unit,
    purchaseDate: doc.purchaseDate,
    expiryDate: doc.expiryDate,
    storageLocation: doc.storageLocation,
    price: doc.price,
    imageUrl: doc.imageUrl,
    barcode: doc.barcode,
    notes: doc.notes,
    consumed: Boolean(doc.consumed),
    createdAt: new Date(doc.createdAt as string).toISOString(),
  } as unknown as FoodItem);
}

function toActivity(doc: Lean): ActivityEvent {
  return compact({
    id: id(doc._id),
    userId: id(doc.userId),
    itemId: doc.itemId,
    name: doc.name,
    category: doc.category,
    quantity: doc.quantity,
    unit: doc.unit,
    price: doc.price,
    kind: doc.kind,
    at: doc.at,
  } as unknown as ActivityEvent);
}

/*
 * THE ONLY place at runtime where {lat, lng} and GeoJSON meet.
 * GeoJSON is [longitude, latitude] — the reverse of how it is said out loud.
 * Get it backwards and $geoNear returns nothing, with no error. The seed
 * generator is the only other place that builds a point. Keep it that way.
 */
const toGeoPoint = (c: Coordinates) => ({
  type: 'Point' as const,
  coordinates: [c.lng, c.lat] as [number, number],
});
function fromGeoPoint(value: unknown): Coordinates {
  const coords = (value as { coordinates?: unknown[] } | undefined)?.coordinates ?? [];
  return { lat: Number(coords[1]), lng: Number(coords[0]) };
}

const OPTIONAL_PROFILE_FIELDS = ['landmark', 'holidays', 'whatsapp', 'gstin', 'zomatoUrl', 'swiggyUrl'] as const;
/** The optional fields a save leaves out, to remove from the stored profile. */
function unsetMissing(input: BusinessProfileInput): Record<string, 1> {
  return Object.fromEntries(OPTIONAL_PROFILE_FIELDS.filter((k) => input[k] === undefined).map((k) => [k, 1]));
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function toBusinessProfile(doc: Lean): BusinessProfile {
  const hours = doc.hours as Record<string, { closed: boolean; open?: string; close?: string }>;
  return compact({
    userId: id(doc.userId),
    name: doc.name,
    type: doc.type,
    cuisines: [...((doc.cuisines as string[]) ?? [])],
    address: doc.address,
    landmark: doc.landmark,
    area: doc.area,
    city: doc.city,
    state: doc.state,
    pin: doc.pin,
    location: fromGeoPoint(doc.location),
    hours: Object.fromEntries(
      WEEKDAYS.map((d) => {
        const h = hours?.[d];
        return [d, h && !h.closed && h.open && h.close ? { closed: false, open: h.open, close: h.close } : { closed: true }];
      })
    ),
    holidays: doc.holidays,
    phone: doc.phone,
    whatsapp: doc.whatsapp,
    gstin: doc.gstin,
    features: [...((doc.features as string[]) ?? [])],
    payments: [...((doc.payments as string[]) ?? [])],
    zomatoUrl: doc.zomatoUrl,
    swiggyUrl: doc.swiggyUrl,
    updatedAt: doc.updatedAt,
  } as unknown as BusinessProfile);
}

function toListing(doc: Lean): Listing {
  return compact({
    id: id(doc._id),
    ownerId: id(doc.ownerId),
    ownerName: doc.ownerName,
    ownerType: doc.ownerType,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    quantity: doc.quantity,
    remainingQuantity: doc.remainingQuantity,
    unit: doc.unit,
    kind: doc.kind,
    price: doc.price,
    originalPrice: doc.originalPrice,
    location: fromGeoPoint(doc.location),
    area: doc.area,
    fulfilment: doc.fulfilment,
    availableUntil: doc.availableUntil,
    imageUrl: doc.imageUrl,
    status: doc.status,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    foodType: doc.foodType,
    allergens: Array.isArray(doc.allergens) ? (doc.allergens as unknown[]).map(String) : undefined,
    tags: Array.isArray(doc.tags) ? (doc.tags as unknown[]).map(String) : undefined,
    offer: doc.offer,
    offerNote: doc.offerNote,
    itemKind: doc.itemKind,
    bestBefore: doc.bestBefore,
    weightKg: doc.weightKg,
    portionSize: typeof doc.portionSize === 'number' ? doc.portionSize : undefined,
    temperature: doc.temperature,
    packed: typeof doc.packed === 'boolean' ? doc.packed : undefined,
    cookedAt: doc.cookedAt,
    pickupUntil: doc.pickupUntil,
    photos: Array.isArray(doc.photos) ? (doc.photos as unknown[]).map(String) : undefined,
  } as unknown as Listing);
}

function toClaim(doc: Lean): Claim {
  const pickup = doc.pickupLocation as Partial<Coordinates> | undefined;
  return compact({
    id: id(doc._id),
    listingId: id(doc.listingId),
    listingTitle: doc.listingTitle,
    listingKind: doc.listingKind,
    claimantId: id(doc.claimantId),
    claimantName: doc.claimantName,
    ownerId: id(doc.ownerId),
    ownerName: doc.ownerName,
    area: doc.area,
    fulfilment: doc.fulfilment,
    quantity: doc.quantity,
    unit: doc.unit,
    portionSize: typeof doc.portionSize === 'number' ? doc.portionSize : undefined,
    total: doc.total,
    originalTotal: typeof doc.originalTotal === 'number' ? doc.originalTotal : undefined,
    status: doc.status,
    availableUntil: doc.availableUntil,
    expiresAt: doc.expiresAt,
    claimantPhone: doc.claimantPhone,
    ownerPhone: doc.ownerPhone,
    pickupLocation:
      typeof pickup?.lat === 'number' && typeof pickup?.lng === 'number'
        ? { lat: pickup.lat, lng: pickup.lng }
        : undefined,
    pickupAddress: doc.pickupAddress,
    pickupCode: doc.pickupCode,
    collectedAt: doc.collectedAt,
    photo: doc.photo,
    pickupUntil: doc.pickupUntil,
    remindedAt: doc.remindedAt ?? undefined,
    quantityKg: typeof doc.quantityKg === 'number' ? doc.quantityKg : undefined,
    refusal: doc.refusal ? compact({ ...(doc.refusal as Record<string, unknown>) }) : undefined,
    refusedAt: doc.refusedAt,
    review: doc.review ? compact({ ...(doc.review as Record<string, unknown>) }) : undefined,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    updatedAt: new Date(doc.updatedAt as string).toISOString(),
  } as unknown as Claim);
}

const OPEN_STATUSES: ClaimStatus[] = ['pending', 'accepted'];

/** Mongo throws on a malformed id; the app should get a 404 instead. */
/** The month a `collectedAt` falls in: nested $cond, latest month checked first. */
function monthBucketExpr(months: MonthBucket[]): unknown {
  return months.reduce<unknown>((otherwise, m) => ({ $cond: [{ $gte: ['$collectedAt', m.fromIso] }, m.month, otherwise] }), null);
}

function isObjectId(value: string): boolean {
  return mongoose.Types.ObjectId.isValid(value) && String(new mongoose.Types.ObjectId(value)) === value;
}

export function createMongoRepositories(): Repositories {
  const users: UserRepository = {
    async findByEmail(email) {
      const doc = await UserModel.findOne({ email: email.trim().toLowerCase() }).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async findById(userId) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findById(userId).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async create(input) {
      const created = await UserModel.create(input);
      return toUser(created.toObject() as Lean);
    },

    async update(userId, patch) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        userId,
        { $set: compact(patch as Record<string, unknown>) },
        { new: true }
      ).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async replaceUnverified(userId, input) {
      if (!isObjectId(userId)) return null;
      const set = compact(input as unknown as Record<string, unknown>);
      const unset = Object.fromEntries(
        (['phone', 'businessName', 'registrationId'] as const).filter((k) => input[k] === undefined).map((k) => [k, 1])
      );
      // Guard and write in one update: a concurrent verification by the real
      // owner makes this match nothing.
      const doc = await UserModel.findOneAndUpdate(
        // A deleted account is never handed to a new sign-up: its old orders point at it.
        { _id: userId, emailVerified: { $ne: true }, deletedAt: { $exists: false } },
        { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
        { new: true }
      ).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async markEmailVerified(userId) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(userId, { $set: { emailVerified: true } }, { new: true }).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async setPassword(userId, passwordHash) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        userId,
        { $set: { passwordHash, emailVerified: true }, $inc: { tokenVersion: 1 } },
        { new: true }
      ).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async bumpTokenVersion(userId) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } }, { new: true }).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async erase(userId, nowIso) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(
        userId,
        {
          $set: { name: ERASED_NAME, email: erasedEmail(userId), passwordHash: null, emailVerified: false, verificationStatus: 'unverified', isAdmin: false, pushTokens: [], deletedAt: nowIso },
          $unset: {
            phone: 1, avatarUrl: 1, businessName: 1, registrationId: 1, fssaiNumber: 1, verificationNote: 1, verifiedAt: 1,
            verificationDocKey: 1, registrationKind: 1, verificationDocType: 1, verificationSubmittedAt: 1,
          },
          $inc: { tokenVersion: 1 },
        },
        { new: true }
      ).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async setAdmin(userId, isAdmin) {
      if (!isObjectId(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(userId, { $set: { isAdmin } }, { new: true }).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async submitVerification(userId, input) {
      if (!isObjectId(userId)) return null;
      const set: Record<string, unknown> = {
        verificationStatus: 'pending',
        verificationDocKey: input.verificationDocKey,
        verificationDocType: input.verificationDocType,
        verificationSubmittedAt: input.submittedAt,
      };
      if (input.fssaiNumber !== undefined) set.fssaiNumber = input.fssaiNumber;
      if (input.registrationId !== undefined) set.registrationId = input.registrationId;
      if (input.registrationKind !== undefined) set.registrationKind = input.registrationKind;
      const doc = await UserModel.findOneAndUpdate(
        // One guarded update (CLAUDE.md concurrency): only from these states.
        { _id: userId, accountType: { $in: ['business', 'ngo'] }, verificationStatus: { $in: ['unverified', 'rejected'] } },
        { $set: set, $unset: { verificationNote: '' } },
        { new: true }
      ).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async decideVerification(userId, decision) {
      if (!isObjectId(userId)) return null;
      const update =
        decision.status === 'verified'
          ? { $set: { verificationStatus: 'verified', verifiedAt: decision.at }, $unset: { verificationNote: '' } }
          : { $set: { verificationStatus: 'rejected', verificationNote: decision.note } };
      const doc = await UserModel.findOneAndUpdate({ _id: userId, verificationStatus: 'pending' }, update, { new: true }).lean<Lean>();
      return doc ? toUser(doc) : null;
    },

    async listPendingVerification(limit) {
      const docs = await UserModel.find({ verificationStatus: 'pending' })
        .sort({ verificationSubmittedAt: 1 })
        .limit(limit)
        .lean<Lean[]>();
      return docs.map(toUser);
    },

    async verifyViaGoogle(userId) {
      if (!isObjectId(userId)) return null;
      const cleared = await UserModel.findOneAndUpdate(
        { _id: userId, emailVerified: { $ne: true }, deletedAt: { $exists: false } },
        { $set: { emailVerified: true, passwordHash: null }, $inc: { tokenVersion: 1 } },
        { new: true }
      ).lean<Lean>();
      if (cleared) return toUser(cleared);
      const doc = await UserModel.findById(userId).lean<Lean>();
      return doc && !doc.deletedAt ? toUser(doc) : null;
    },
  };

  const codes: CodeRepository = {
    async issue({ userId, purpose, codeHash, expiresAt, nowIso }) {
      await CodeModel.updateMany({ userId, purpose, consumedAt: null }, { $set: { consumedAt: nowIso } });
      const created = await CodeModel.create({ userId, purpose, codeHash, attempts: 0, expiresAt, createdAt: nowIso });
      return toCode(created.toObject() as Lean);
    },

    async countIssuedSince(userId, purpose, sinceIso) {
      if (!isObjectId(userId)) return 0;
      return CodeModel.countDocuments({ userId, purpose, createdAt: { $gte: sinceIso } });
    },

    async recordAttempt(userId, purpose, nowIso, maxAttempts) {
      if (!isObjectId(userId)) return null;
      const doc = await CodeModel.findOneAndUpdate(
        { userId, purpose, consumedAt: null, expiresAt: { $gt: nowIso }, attempts: { $lt: maxAttempts } },
        { $inc: { attempts: 1 } },
        { new: true, sort: { createdAt: -1 } }
      ).lean<Lean>();
      return doc ? toCode(doc) : null;
    },

    async consume(userId, codeId, nowIso) {
      if (!isObjectId(userId) || !isObjectId(codeId)) return false;
      const result = await CodeModel.updateOne({ _id: codeId, userId, consumedAt: null }, { $set: { consumedAt: nowIso } });
      return result.modifiedCount === 1;
    },
  };

  const sessions: SessionRepository = {
    async create({ userId, refreshHash, expiresAt, userAgent, nowIso }) {
      const created = await SessionModel.create({
        userId,
        refreshHash,
        ...(userAgent ? { userAgent } : {}),
        createdAt: nowIso,
        lastUsedAt: nowIso,
        expiresAt,
      });
      return toSession(created.toObject() as Lean);
    },

    async rotate(oldHash, newHash, nowIso, expiresAt) {
      const doc = await SessionModel.findOneAndUpdate(
        { refreshHash: oldHash, revokedAt: null, expiresAt: { $gt: nowIso } },
        { $set: { refreshHash: newHash, previousHash: oldHash, lastUsedAt: nowIso, expiresAt } },
        { new: true }
      ).lean<Lean>();
      return doc ? toSession(doc) : null;
    },

    async findByPreviousHash(hash) {
      const doc = await SessionModel.findOne({ previousHash: hash }).lean<Lean>();
      return doc ? toSession(doc) : null;
    },

    async revokeByHash(hash, nowIso) {
      await SessionModel.updateOne({ refreshHash: hash, revokedAt: null }, { $set: { revokedAt: nowIso } });
    },

    async revoke(userId, sessionId, nowIso) {
      if (!isObjectId(userId) || !isObjectId(sessionId)) return;
      await SessionModel.updateOne({ _id: sessionId, userId, revokedAt: null }, { $set: { revokedAt: nowIso } });
    },

    async revokeAllForUser(userId, nowIso) {
      if (!isObjectId(userId)) return 0;
      const result = await SessionModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: nowIso } });
      return result.modifiedCount;
    },
  };

  const food: FoodRepository = {
    async listFor(userId) {
      const docs = await FoodModel.find({ userId }).sort({ createdAt: -1 }).lean<Lean[]>();
      return docs.map(toFood);
    },

    async findById(userId, itemId) {
      if (!isObjectId(itemId)) return null;
      // Always filtered by userId as well as id, so guessing an id from
      // another account returns nothing rather than someone else's food.
      const doc = await FoodModel.findOne({ _id: itemId, userId }).lean<Lean>();
      return doc ? toFood(doc) : null;
    },

    async create(userId, input) {
      const created = await FoodModel.create({ ...input, userId, consumed: false });
      return toFood(created.toObject() as Lean);
    },

    async update(userId, itemId, patch) {
      if (!isObjectId(itemId)) return null;
      const doc = await FoodModel.findOneAndUpdate(
        { _id: itemId, userId },
        { $set: compact(patch as Record<string, unknown>) },
        { new: true }
      ).lean<Lean>();
      return doc ? toFood(doc) : null;
    },

    async remove(userId, itemId) {
      if (!isObjectId(itemId)) return null;
      const doc = await FoodModel.findOneAndDelete({ _id: itemId, userId }).lean<Lean>();
      return doc ? toFood(doc) : null;
    },
  };

  const activity: ActivityRepository = {
    async listFor(userId, limit = 500) {
      const docs = await ActivityModel.find({ userId })
        .sort({ at: -1 })
        .limit(limit)
        .lean<Lean[]>();
      return docs.map(toActivity);
    },

    async record(event) {
      const created = await ActivityModel.create(event);
      return toActivity(created.toObject() as Lean);
    },

    async removeLastConsumed(userId, itemId) {
      const doc = await ActivityModel.findOne({ userId, itemId, kind: 'consumed' })
        .sort({ at: -1 })
        .lean<Lean>();
      if (doc) await ActivityModel.deleteOne({ _id: doc._id });
    },
  };

  /*
   * Listings and claims. No transactions anywhere below, on purpose: Cosmos
   * limits them to one unsharded collection with a 5-second timeout. Every
   * guarantee here comes from single-document conditional updates, which
   * are atomic on both real MongoDB and Cosmos.
   */
  const listings: ListingRepository = {
    async nearby(viewer, radiusKm, nowIso, limit = 100) {
      const docs = await ListingModel.aggregate<Lean & { distanceM: number }>([
        {
          $geoNear: {
            near: toGeoPoint(viewer),
            // Required on Cosmos vCore, which does not infer the index the
            // way MongoDB does. Without it the query errors there.
            key: 'location',
            distanceField: 'distanceM',
            maxDistance: radiusKm * 1000,
            spherical: true,
            query: { status: 'active', availableUntil: { $gt: nowIso }, remainingQuantity: { $gt: 0 } },
          },
        },
        { $limit: limit },
      ]);
      return docs.map((d): NearbyListing => ({ ...toListing(d), distanceKm: d.distanceM / 1000 }));
    },

    async findById(listingId) {
      if (!isObjectId(listingId)) return null;
      const doc = await ListingModel.findById(listingId).lean<Lean>();
      return doc ? toListing(doc) : null;
    },

    async listByOwner(ownerId) {
      if (!isObjectId(ownerId)) return [];
      const docs = await ListingModel.find({ ownerId }).sort({ createdAt: -1 }).lean<Lean[]>();
      return docs.map(toListing);
    },

    async create(owner, input) {
      const created = await ListingModel.create({
        ...input,
        location: toGeoPoint(input.location),
        ownerId: owner.id,
        ownerName: owner.name,
        ownerType: owner.accountType,
        remainingQuantity: input.quantity,
        status: 'active',
      });
      return toListing(created.toObject() as Lean);
    },

    async pickupAddress(listingId) {
      if (!isObjectId(listingId)) return null;
      const doc = await ListingModel.findById(listingId).select({ pickupAddress: 1 }).lean<Lean>();
      return typeof doc?.pickupAddress === 'string' ? doc.pickupAddress : null;
    },

    async removeForOwner(ownerId, listingId) {
      if (!isObjectId(listingId)) return null;
      const doc = await ListingModel.findOneAndDelete({ _id: listingId, ownerId }).lean<Lean>();
      return doc ? toListing(doc) : null;
    },

    async reserve(listingId, quantity, nowIso) {
      if (!isObjectId(listingId)) return null;
      // Filter and $inc are applied under one document lock: of two callers
      // racing for the last plates, exactly one matches. NEVER replace this
      // with findById + check + save — that is the lost-update bug.
      const won = await ListingModel.findOneAndUpdate(
        {
          _id: listingId,
          status: 'active',
          remainingQuantity: { $gte: quantity },
          availableUntil: { $gt: nowIso },
        },
        { $inc: { remainingQuantity: -quantity } },
        { new: true }
      ).lean<Lean>();
      if (!won) return null;

      if ((won.remainingQuantity as number) <= 0) {
        // Conditional too: if stock came back in between, it stays active.
        await ListingModel.updateOne(
          { _id: listingId, status: 'active', remainingQuantity: { $lte: 0 } },
          { $set: { status: 'reserved' } }
        );
        won.status = 'reserved';
      }
      return toListing(won);
    },

    async release(listingId, quantity) {
      if (!isObjectId(listingId)) return;
      await ListingModel.updateOne({ _id: listingId }, { $inc: { remainingQuantity: quantity } });
      // Only a `reserved` listing reopens. Setting `active` unconditionally
      // would revive a listing the owner had already closed or that expired.
      await ListingModel.updateOne(
        { _id: listingId, status: 'reserved', remainingQuantity: { $gt: 0 } },
        { $set: { status: 'active' } }
      );
    },
  };

  const claims: ClaimRepository = {
    async create(input) {
      try {
        const created = await ClaimModel.create({ ...input, status: 'pending', open: true });
        return toClaim(created.toObject() as Lean);
      } catch (err) {
        // The partial unique index fired: this person already has an open
        // claim on this listing. Expected, not a fault.
        if ((err as { code?: number }).code === 11000) throw ApiError.conflict(DUPLICATE_OPEN_CLAIM);
        throw err;
      }
    },

    async findFor(userId, claimId) {
      if (!isObjectId(claimId) || !isObjectId(userId)) return null;
      const doc = await ClaimModel.findOne({
        _id: claimId,
        $or: [{ claimantId: userId }, { ownerId: userId }],
      }).lean<Lean>();
      return doc ? toClaim(doc) : null;
    },

    async listFor(userId) {
      if (!isObjectId(userId)) return [];
      const docs = await ClaimModel.find({ $or: [{ claimantId: userId }, { ownerId: userId }] })
        .sort({ createdAt: -1 })
        .lean<Lean[]>();
      return docs.map(toClaim);
    },

    async transition(claimId, guard, patch) {
      if (!isObjectId(claimId)) return null;
      const filter: Record<string, unknown> = { _id: claimId, status: { $in: guard.from } };
      if (guard.ownerId !== undefined) {
        if (!isObjectId(guard.ownerId)) return null;
        filter.ownerId = guard.ownerId;
      }
      if (guard.claimantId !== undefined) {
        if (!isObjectId(guard.claimantId)) return null;
        filter.claimantId = guard.claimantId;
      }
      if (guard.pickupCode !== undefined) filter.pickupCode = guard.pickupCode;

      const doc = await ClaimModel.findOneAndUpdate(
        filter,
        // `open` is derived from the new status in the same write, so the
        // unique index can never disagree with what the claim says.
        { $set: { ...compact(patch as Record<string, unknown>), open: OPEN_STATUSES.includes(patch.status) } },
        { new: true }
      ).lean<Lean>();
      return doc ? toClaim(doc) : null;
    },

    async dueReminders(nowIso, untilIso, limit = 100) {
      const docs = await ClaimModel.find({ status: 'accepted', remindedAt: null, pickupUntil: { $gt: nowIso, $lte: untilIso } })
        .limit(limit)
        .lean<Lean[]>();
      return docs.map(toClaim);
    },

    async markReminded(claimId, nowIso) {
      if (!isObjectId(claimId)) return false;
      const result = await ClaimModel.updateOne({ _id: claimId, remindedAt: null }, { $set: { remindedAt: nowIso } });
      return result.modifiedCount === 1;
    },

    async forgetParty(userId, placeholderName) {
      if (!isObjectId(userId)) return;
      await ClaimModel.updateMany({ claimantId: userId }, { $set: { claimantName: placeholderName }, $unset: { claimantPhone: 1 } });
      await ClaimModel.updateMany({ ownerId: userId }, { $set: { ownerName: placeholderName }, $unset: { ownerPhone: 1 } });
      // Their words go too; the stars stay in the business's average.
      await ClaimModel.updateMany({ claimantId: userId, 'review.comment': { $exists: true } }, { $unset: { 'review.comment': 1 } });
    },

    async review(claimId, claimantId, review) {
      if (!isObjectId(claimId) || !isObjectId(claimantId)) return null;
      const doc = await ClaimModel.findOneAndUpdate(
        { _id: claimId, claimantId, status: 'collected', review: null },
        { $set: { review: compact(review as unknown as Record<string, unknown>) } },
        { new: true }
      ).lean<Lean>();
      return doc ? toClaim(doc) : null;
    },

    async ratingFor(ownerId) {
      if (!isObjectId(ownerId)) return { average: 0, count: 0 };
      const [row] = await ClaimModel.aggregate<{ average: number; count: number }>([
        { $match: { ownerId: new mongoose.Types.ObjectId(ownerId), 'review.stars': { $gte: 1 } } },
        { $group: { _id: null, average: { $avg: '$review.stars' }, count: { $sum: 1 } } },
      ]);
      return row ? { average: Math.round(row.average * 10) / 10, count: row.count } : { average: 0, count: 0 };
    },

    async recentReviews(ownerId, limit) {
      if (!isObjectId(ownerId)) return [];
      const docs = await ClaimModel.find({ ownerId, 'review.stars': { $gte: 1 } })
        .sort({ 'review.at': -1 })
        .limit(limit)
        .select({ review: 1, claimantName: 1 })
        .lean<Lean[]>();
      return docs.map((d) => publicReview(d.review as ClaimReview, String(d.claimantName)));
    },

    async expiredOpen(nowIso, limit = 100) {
      const docs = await ClaimModel.find({ status: { $in: ['pending', 'accepted'] }, expiresAt: { $lte: nowIso } })
        .limit(limit)
        .lean<Lean[]>();
      return docs.map(toClaim);
    },
  };

  const toPush = (d: Lean): PushSubscriptionRecord => {
    const keys = (d.keys ?? {}) as { p256dh?: unknown; auth?: unknown };
    return {
      id: id(d._id),
      userId: id(d.userId),
      endpoint: String(d.endpoint),
      keys: { p256dh: String(keys.p256dh), auth: String(keys.auth) },
      location: fromGeoPoint(d.location),
      radiusKm: Number(d.radiusKm),
      donations: d.donations === true,
      sales: d.sales === true,
      vegOnly: d.vegOnly === true,
      // Devices from before order notifications existed get them too: they are about the person's own orders.
      orders: d.orders !== false,
      language: d.language === 'hi' ? 'hi' : 'en',
      createdAt: String(d.createdAt),
      ...(d.lastSentAt ? { lastSentAt: String(d.lastSentAt) } : {}),
    };
  };

  /** Devices that asked to hear about food nearby. Single-document updates only. */
  const push: PushRepository = {
    async upsert(input, nowIso) {
      const doc = await PushSubscriptionModel.findOneAndUpdate(
        { endpoint: input.endpoint },
        {
          $set: {
            userId: input.userId,
            keys: input.keys,
            location: toGeoPoint(input.location),
            radiusKm: input.radiusKm,
            donations: input.donations,
            sales: input.sales,
            vegOnly: input.vegOnly,
            orders: input.orders,
            language: input.language,
          },
          $setOnInsert: { createdAt: nowIso },
        },
        { upsert: true, new: true, runValidators: true }
      ).lean<Lean>();
      if (!doc) throw new Error('push subscription upsert returned nothing');
      return toPush(doc);
    },

    async remove(userId, endpoint) {
      if (!isObjectId(userId)) return false;
      const result = await PushSubscriptionModel.deleteOne({ userId, endpoint });
      return result.deletedCount === 1;
    },

    async listForUser(userId) {
      if (!isObjectId(userId)) return [];
      const docs = await PushSubscriptionModel.find({ userId }).lean<Lean[]>();
      return docs.map(toPush);
    },

    async near(point, maxKm) {
      const docs = await PushSubscriptionModel.aggregate<Lean & { distanceM: number }>([
        // key: 'location' is required on Cosmos vCore (Azure gotcha 1).
        { $geoNear: { near: toGeoPoint(point), key: 'location', distanceField: 'distanceM', maxDistance: maxKm * 1000, spherical: true } },
        { $limit: 5000 },
      ]);
      return docs.map((d) => ({ ...toPush(d), distanceKm: d.distanceM / 1000 }));
    },

    async claimSendSlot(subscriptionId, nowIso, notBeforeIso) {
      if (!isObjectId(subscriptionId)) return false;
      const result = await PushSubscriptionModel.updateOne(
        { _id: subscriptionId, $or: [{ lastSentAt: null }, { lastSentAt: { $lt: notBeforeIso } }] },
        { $set: { lastSentAt: nowIso } }
      );
      return result.modifiedCount === 1;
    },

    async removeEndpoint(endpoint) {
      await PushSubscriptionModel.deleteOne({ endpoint });
    },

    async removeForUser(userId) {
      if (!isObjectId(userId)) return;
      await PushSubscriptionModel.deleteMany({ userId });
    },
  };

  const stats: StatsRepository = {
    async overview(nowIso, sinceIso) {
      const [buyer, ngo, business, pendingVerifications, listingsLive, pickupsToday, rescued] = await Promise.all([
        UserModel.countDocuments({ accountType: { $in: ['buyer', LEGACY_BUYER] } }),
        UserModel.countDocuments({ accountType: 'ngo' }),
        UserModel.countDocuments({ accountType: 'business' }),
        UserModel.countDocuments({ verificationStatus: 'pending' }),
        ListingModel.countDocuments({ status: 'active', availableUntil: { $gt: nowIso } }),
        ClaimModel.countDocuments({ status: 'collected', collectedAt: { $gte: sinceIso } }),
        ClaimModel.aggregate<{ total: number }>([{ $match: { status: 'collected' } }, { $group: { _id: null, total: { $sum: '$quantity' } } }]),
      ]);
      return { accounts: { buyer, ngo, business }, pendingVerifications, listingsLive, pickupsToday, servingsRescued: rescued[0]?.total ?? 0 };
    },
    async impact(months) {
      // kg per pickup: the stored quantityKg, or servings × KG_PER_MEAL for pickups from before it was stored.
      const kgExpr = { $ifNull: ['$quantityKg', { $multiply: ['$quantity', KG_PER_MEAL] }] };
      const [totals, monthRows, verifiedDonors, verifiedNgos] = await Promise.all([
        ClaimModel.aggregate<{ kg: number; servings: number; pickups: number }>([
          { $match: { status: 'collected' } },
          { $group: { _id: null, kg: { $sum: kgExpr }, servings: { $sum: '$quantity' }, pickups: { $sum: 1 } } },
        ]),
        months.length === 0
          ? Promise.resolve([])
          : ClaimModel.aggregate<{ _id: string; kg: number }>([
              { $match: { status: 'collected', collectedAt: { $gte: months[0]!.fromIso } } },
              // Which month: the latest whose start is not after collectedAt (ISO strings compare
              // in time order). Nested $cond rather than $switch: plain and supported everywhere.
              { $group: { _id: monthBucketExpr(months), kg: { $sum: kgExpr } } },
            ]),
        UserModel.countDocuments({ accountType: 'business', verificationStatus: 'verified', deletedAt: { $exists: false } }),
        UserModel.countDocuments({ accountType: 'ngo', verificationStatus: 'verified', deletedAt: { $exists: false } }),
      ]);
      const t = totals[0];
      return {
        kg: t?.kg ?? 0,
        servings: t?.servings ?? 0,
        pickups: t?.pickups ?? 0,
        verifiedDonors,
        verifiedNgos,
        byMonth: months.map((m) => ({ month: m.month, kg: monthRows.find((r) => r._id === m.month)?.kg ?? 0 })),
      };
    },
    async personalImpact(userId, sinceIso) {
      if (!isObjectId(userId)) return { kgSince: 0, kgEver: 0, servingsEver: 0, pickupsEver: 0 };
      const kgExpr = { $ifNull: ['$quantityKg', { $multiply: ['$quantity', KG_PER_MEAL] }] };
      const id = new mongoose.Types.ObjectId(userId);
      const [row] = await ClaimModel.aggregate<{ kgSince: number; kgEver: number; servingsEver: number; pickupsEver: number }>([
        { $match: { status: 'collected', $or: [{ claimantId: id }, { ownerId: id }] } },
        {
          $group: {
            _id: null,
            kgEver: { $sum: kgExpr },
            kgSince: { $sum: { $cond: [{ $gte: ['$collectedAt', sinceIso] }, kgExpr, 0] } },
            servingsEver: { $sum: '$quantity' },
            pickupsEver: { $sum: 1 },
          },
        },
      ]);
      return { kgSince: row?.kgSince ?? 0, kgEver: row?.kgEver ?? 0, servingsEver: row?.servingsEver ?? 0, pickupsEver: row?.pickupsEver ?? 0 };
    },
    async recent(sinceIso) {
      const [users, claims] = await Promise.all([
        // Accounts use Mongoose timestamps (a Date); claims store ISO strings.
        UserModel.find({ createdAt: { $gte: new Date(sinceIso) } }, { createdAt: 1 }).lean<Lean[]>(),
        ClaimModel.find({ status: 'collected', collectedAt: { $gte: sinceIso } }, { collectedAt: 1, quantity: 1 }).lean<Lean[]>(),
      ]);
      return {
        signups: users.map((u) => new Date(u.createdAt as string | Date).toISOString()),
        pickups: claims.map((c) => ({ collectedAt: String(c.collectedAt), quantity: Number(c.quantity) })),
      };
    },
  };

  const businesses: BusinessRepository = {
    async save(userId, input, nowIso) {
      if (!isObjectId(userId)) throw new Error('bad user id');
      const doc = await BusinessProfileModel.findOneAndUpdate(
        { userId },
        // Replaces the whole profile: a field the business cleared is cleared here too.
        { $set: { ...input, location: toGeoPoint(input.location), userId, updatedAt: nowIso }, $unset: unsetMissing(input) },
        { upsert: true, new: true, runValidators: true }
      ).lean<Lean>();
      return toBusinessProfile(doc as Lean);
    },
    async findOwn(userId) {
      if (!isObjectId(userId)) return null;
      const doc = await BusinessProfileModel.findOne({ userId }).lean<Lean>();
      return doc ? toBusinessProfile(doc) : null;
    },
    async findPublic(userId) {
      const own = await businesses.findOwn(userId);
      return own ? publicBusiness(own) : null;
    },
    async search(viewer, radiusKm, query, limit) {
      const q = query.trim();
      const docs = await BusinessProfileModel.aggregate<Lean & { distanceM: number }>([
        {
          $geoNear: {
            near: toGeoPoint(viewer),
            key: 'location', // required on Cosmos vCore (see listings.nearby)
            distanceField: 'distanceM',
            maxDistance: radiusKm * 1000,
            spherical: true,
            // Plain text, never a pattern: whatever is typed is escaped.
            query: q ? { $or: ['name', 'area', 'city'].map((field) => ({ [field]: { $regex: escapeRegex(q), $options: 'i' } })) } : {},
          },
        },
        { $limit: limit },
      ]);
      return docs.map((d) => publicBusiness(toBusinessProfile(d), d.distanceM / 1000));
    },
    async remove(userId) {
      if (!isObjectId(userId)) return;
      await BusinessProfileModel.deleteOne({ userId });
    },
  };

  const usage: UsageRepository = {
    async take(key, day, limit) {
      try {
        // ONE guarded update. Under the limit: counted. At the limit: the
        // filter misses, the upsert collides with the unique (key, day) row.
        await UsageModel.updateOne({ key, day, count: { $lt: limit } }, { $inc: { count: 1 } }, { upsert: true });
        return true;
      } catch (err) {
        if ((err as { code?: number }).code === 11000) return false;
        throw err;
      }
    },
    async giveBack(key, day) {
      await UsageModel.updateOne({ key, day, count: { $gt: 0 } }, { $inc: { count: -1 } });
    },
    async used(key, day) {
      const doc = await UsageModel.findOne({ key, day }).lean<Lean>();
      return doc ? Number(doc.count) : 0;
    },
  };

  return { users, businesses, codes, sessions, food, activity, listings, claims, push, stats, usage, kind: 'mongo' };
}
