import { randomUUID } from 'node:crypto';
import type { ActivityEvent, FoodItem, StoredUser } from '../../types/index.js';
import type {
  ActivityRepository,
  FoodItemPatch,
  FoodRepository,
  NewFoodItem,
  NewUser,
  Repositories,
  UserPatch,
  UserRepository,
} from '../repositories.js';

/**
 * Storage that lives in the process.
 *
 * Two jobs: `npm run dev` works with zero setup, and the routes can be tested
 * without a database. It is NOT a fallback for production — `config/env.ts`
 * refuses to start there without a real MONGODB_URI, because a server that
 * silently forgets everything on restart is worse than one that will not boot.
 *
 * Everything is cloned on the way in and out. Handing back the stored object
 * would let a caller mutate the "database" by editing a value it was given,
 * which the Mongo implementation would never allow — and a test that passes
 * only because of that difference is worse than no test.
 */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function createMemoryRepositories(): Repositories {
  const users = new Map<string, StoredUser>();
  const food = new Map<string, FoodItem>();
  const activity: ActivityEvent[] = [];

  const userRepo: UserRepository = {
    async findByEmail(email) {
      const match = [...users.values()].find(
        (u) => u.email.toLowerCase() === email.trim().toLowerCase()
      );
      return match ? clone(match) : null;
    },

    async findById(id) {
      const found = users.get(id);
      return found ? clone(found) : null;
    },

    async create(input: NewUser) {
      const user: StoredUser = {
        ...input,
        email: input.email.trim().toLowerCase(),
        id: randomUUID(),
        createdAt: new Date().toISOString(),
      };
      users.set(user.id, user);
      return clone(user);
    },

    async update(id, patch: UserPatch) {
      const existing = users.get(id);
      if (!existing) return null;
      // Only the fields the patch actually carries; `undefined` in a patch
      // means "not mentioned", not "clear it".
      const next: StoredUser = { ...existing };
      for (const [key, value] of Object.entries(patch) as [keyof UserPatch, unknown][]) {
        if (value !== undefined) (next as Record<string, unknown>)[key] = value;
      }
      users.set(id, next);
      return clone(next);
    },
  };

  const foodRepo: FoodRepository = {
    async listFor(userId) {
      return [...food.values()]
        .filter((i) => i.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(clone);
    },

    async findById(userId, id) {
      const found = food.get(id);
      // Scoped by user, so one account can never read another's item by
      // guessing an id.
      return found && found.userId === userId ? clone(found) : null;
    },

    async create(userId, input: NewFoodItem) {
      const item: FoodItem = {
        ...input,
        id: randomUUID(),
        userId,
        consumed: false,
        createdAt: new Date().toISOString(),
      };
      food.set(item.id, item);
      return clone(item);
    },

    async update(userId, id, patch: FoodItemPatch) {
      const existing = food.get(id);
      if (!existing || existing.userId !== userId) return null;
      const next: FoodItem = { ...existing };
      for (const [key, value] of Object.entries(patch) as [keyof FoodItemPatch, unknown][]) {
        if (value !== undefined) (next as Record<string, unknown>)[key] = value;
      }
      // Identity is never patchable, whatever the body contained.
      next.id = existing.id;
      next.userId = existing.userId;
      next.createdAt = existing.createdAt;
      food.set(id, next);
      return clone(next);
    },

    async remove(userId, id) {
      const existing = food.get(id);
      if (!existing || existing.userId !== userId) return null;
      food.delete(id);
      return clone(existing);
    },
  };

  const activityRepo: ActivityRepository = {
    async listFor(userId, limit = 500) {
      return activity
        .filter((e) => e.userId === userId)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, limit)
        .map(clone);
    },

    async record(event) {
      const stored: ActivityEvent = { ...event, id: randomUUID() };
      activity.push(stored);
      return clone(stored);
    },

    async removeLastConsumed(userId, itemId) {
      // Most recent first, so the one being undone is the one removed.
      const index = activity
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => e.userId === userId && e.itemId === itemId && e.kind === 'consumed')
        .sort((a, b) => b.e.at.localeCompare(a.e.at))[0]?.i;
      if (index !== undefined) activity.splice(index, 1);
    },
  };

  return { users: userRepo, food: foodRepo, activity: activityRepo, kind: 'memory' };
}
