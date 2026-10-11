import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { ActivityModel, FoodModel, UserModel } from './models.js';
import type {
  ActivityRepository,
  FoodRepository,
  Repositories,
  UserRepository,
} from '../repositories.js';
import type { ActivityEvent, FoodItem, StoredUser } from '../../types/index.js';

/**
 * The Mongoose implementation.
 *
 * Every method returns plain objects shaped exactly like the in-memory
 * version returns, so a route cannot behave differently depending on which
 * store is behind it. `.lean()` plus an explicit mapper rather than
 * `toJSON()` — lean documents skip the schema transform, and relying on a
 * transform that does not run is how `_id` ends up in a response.
 */

export async function connectMongo(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongodbUri, {
    // Fail fast rather than queueing writes against a server that is not
    // there — a request that hangs for thirty seconds is worse than one that
    // returns an error the app can show.
    serverSelectionTimeoutMS: 8000,
  });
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
    accountType: doc.accountType,
    avatarUrl: doc.avatarUrl,
    businessName: doc.businessName,
    registrationId: doc.registrationId,
    createdAt: new Date(doc.createdAt as string).toISOString(),
    // Explicitly kept as null rather than dropped: a Google account has no
    // password, and the difference between "no password" and "field missing"
    // is the difference between a safe sign-in check and a broken one.
    passwordHash: (doc.passwordHash as string | null) ?? null,
  } as unknown as StoredUser);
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

/** Mongo throws on a malformed id; the app should get a 404 instead. */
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

  return { users, food, activity, kind: 'mongo' };
}
