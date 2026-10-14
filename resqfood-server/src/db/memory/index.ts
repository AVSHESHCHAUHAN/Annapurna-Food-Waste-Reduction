import { randomUUID } from 'node:crypto';
import type { ActivityEvent, Claim, ClaimStatus, FoodItem, Listing, StoredUser } from '../../types/index.js';
import { ApiError } from '../../utils/errors.js';
import { haversineKm } from '../../utils/geo.js';
import {
  DUPLICATE_OPEN_CLAIM,
  type ActivityRepository,
  type ClaimRepository,
  type ListingRepository,
  type FoodItemPatch,
  type FoodRepository,
  type NewFoodItem,
  type NewUser,
  type Repositories,
  type UserPatch,
  type UserRepository,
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

/** Mirrors the `open` flag the Mongo partial unique index is built on. */
const OPEN: ClaimStatus[] = ['pending', 'accepted'];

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

    async setVerification(id, status, note) {
      const existing = users.get(id);
      if (!existing) return null;
      const next: StoredUser = { ...existing, verificationStatus: status };
      if (note !== undefined) next.verificationNote = note;
      if (status === 'verified') next.verifiedAt = new Date().toISOString();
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

  /*
   * Listings and claims.
   *
   * Every method below does its check and its write in one synchronous block
   * with no `await` in between. That is what makes it atomic here — the same
   * guarantee a single-document conditional update gives in Mongo. Adding an
   * `await` between the check and the write would reintroduce the
   * lost-update bug, in tests only, and hide it.
   */
  const listings = new Map<string, Listing>();
  const claims = new Map<string, Claim>();

  const listingRepo: ListingRepository = {
    async nearby(viewer, radiusKm, nowIso, limit = 100) {
      return [...listings.values()]
        .filter((l) => l.status === 'active' && l.availableUntil > nowIso && l.remainingQuantity > 0)
        .map((l) => ({ ...clone(l), distanceKm: haversineKm(viewer, l.location) }))
        .filter((l) => l.distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, limit);
    },

    async findById(id) {
      const found = listings.get(id);
      return found ? clone(found) : null;
    },

    async listByOwner(ownerId) {
      return [...listings.values()]
        .filter((l) => l.ownerId === ownerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(clone);
    },

    async create(owner, input) {
      const listing: Listing = {
        ...clone(input),
        id: randomUUID(),
        ownerId: owner.id,
        ownerName: owner.name,
        ownerType: owner.accountType,
        remainingQuantity: input.quantity,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      listings.set(listing.id, listing);
      return clone(listing);
    },

    async removeForOwner(ownerId, id) {
      const existing = listings.get(id);
      if (!existing || existing.ownerId !== ownerId) return null;
      listings.delete(id);
      return clone(existing);
    },

    async reserve(id, quantity, nowIso) {
      const l = listings.get(id);
      if (!l || l.status !== 'active' || l.availableUntil <= nowIso || l.remainingQuantity < quantity) {
        return null;
      }
      l.remainingQuantity -= quantity;
      if (l.remainingQuantity <= 0) l.status = 'reserved';
      return clone(l);
    },

    async release(id, quantity) {
      const l = listings.get(id);
      if (!l) return;
      l.remainingQuantity += quantity;
      if (l.status === 'reserved' && l.remainingQuantity > 0) l.status = 'active';
    },
  };

  const claimRepo: ClaimRepository = {
    async create(input) {
      const duplicate = [...claims.values()].some(
        (c) => c.listingId === input.listingId && c.claimantId === input.claimantId && OPEN.includes(c.status)
      );
      if (duplicate) throw ApiError.conflict(DUPLICATE_OPEN_CLAIM);

      const at = new Date().toISOString();
      const claim: Claim = { ...clone(input), id: randomUUID(), status: 'pending', createdAt: at, updatedAt: at };
      claims.set(claim.id, claim);
      return clone(claim);
    },

    async findFor(userId, id) {
      const c = claims.get(id);
      return c && (c.claimantId === userId || c.ownerId === userId) ? clone(c) : null;
    },

    async listFor(userId) {
      return [...claims.values()]
        .filter((c) => c.claimantId === userId || c.ownerId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(clone);
    },

    async transition(id, guard, patch) {
      const c = claims.get(id);
      if (
        !c ||
        !guard.from.includes(c.status) ||
        (guard.ownerId !== undefined && c.ownerId !== guard.ownerId) ||
        (guard.claimantId !== undefined && c.claimantId !== guard.claimantId) ||
        (guard.pickupCode !== undefined && c.pickupCode !== guard.pickupCode)
      ) {
        return null;
      }
      for (const [key, value] of Object.entries(patch)) {
        if (value !== undefined) (c as Record<string, unknown>)[key] = clone(value);
      }
      c.updatedAt = new Date().toISOString();
      return clone(c);
    },

    async expiredPending(nowIso, limit = 100) {
      return [...claims.values()]
        .filter((c) => c.status === 'pending' && c.expiresAt <= nowIso)
        .slice(0, limit)
        .map(clone);
    },
  };

  return {
    users: userRepo,
    food: foodRepo,
    activity: activityRepo,
    listings: listingRepo,
    claims: claimRepo,
    kind: 'memory',
  };
}
