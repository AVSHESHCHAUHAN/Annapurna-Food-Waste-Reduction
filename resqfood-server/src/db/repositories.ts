import type { ActivityEvent, FoodItem, StoredUser } from '../types/index.js';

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

export type Repositories = {
  users: UserRepository;
  food: FoodRepository;
  activity: ActivityRepository;
  /** What the server is actually running on, for the startup banner. */
  readonly kind: 'mongo' | 'memory';
};
