import { randomUUID } from 'node:crypto';
import type { ActivityEvent, BusinessProfile, Claim, ClaimReview, ClaimStatus, FoodItem, Listing, StoredUser } from '../../types/index.js';
import { publicReview } from '../../utils/reviews.js';
import { ERASED_NAME, erasedEmail } from '../../types/index.js';
import { kgForServings } from '../../config/impact.js';
import { ApiError } from '../../utils/errors.js';
import { haversineKm } from '../../utils/geo.js';
import { publicBusiness } from '../../utils/business.js';
import {
  DUPLICATE_OPEN_CLAIM,
  type ActivityRepository,
  type BusinessRepository,
  type CodeRepository,
  type OneTimeCode,
  type Session,
  type SessionRepository,
  type UnverifiedSignUp,
  type ClaimRepository,
  type ListingRepository,
  type PushRepository,
  type PushSubscriptionRecord,
  type StatsRepository,
  type UsageRepository,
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
  /** Listing id -> private pickup address (never part of a Listing). */
  const addresses = new Map<string, string>();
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

    async replaceUnverified(id, input: UnverifiedSignUp) {
      const existing = users.get(id);
      // A deleted account is never handed to a new sign-up: its old orders point at it.
      if (!existing || existing.emailVerified || existing.deletedAt) return null;
      const next: StoredUser = { ...existing, ...input };
      // Same as the Mongo $unset: optional details the new sign-up left out
      // are cleared, not inherited from whoever signed up before.
      for (const key of ['phone', 'businessName', 'registrationId'] as const) {
        if (input[key] === undefined) delete next[key];
      }
      for (const key of Object.keys(next) as (keyof StoredUser)[]) {
        if (next[key] === undefined) delete next[key];
      }
      users.set(id, next);
      return clone(next);
    },

    async markEmailVerified(id) {
      const existing = users.get(id);
      if (!existing) return null;
      existing.emailVerified = true;
      return clone(existing);
    },

    async setPassword(id, passwordHash) {
      const existing = users.get(id);
      if (!existing) return null;
      existing.passwordHash = passwordHash;
      existing.emailVerified = true;
      existing.tokenVersion += 1;
      return clone(existing);
    },

    async bumpTokenVersion(id) {
      const existing = users.get(id);
      if (!existing) return null;
      existing.tokenVersion += 1;
      return clone(existing);
    },

    async erase(id, nowIso) {
      const existing = users.get(id);
      if (!existing) return null;
      const erased: StoredUser = {
        id,
        name: ERASED_NAME,
        email: erasedEmail(id),
        accountType: existing.accountType,
        verificationStatus: 'unverified',
        emailVerified: false,
        language: existing.language,
        createdAt: existing.createdAt,
        passwordHash: null,
        pushTokens: [],
        tokenVersion: existing.tokenVersion + 1,
        deletedAt: nowIso,
      };
      users.set(id, erased);
      return clone(erased);
    },

    async setAdmin(id, isAdmin) {
      const existing = users.get(id);
      if (!existing) return null;
      if (isAdmin) existing.isAdmin = true;
      else delete existing.isAdmin;
      return clone(existing);
    },

    async submitVerification(id, input) {
      const existing = users.get(id);
      if (!existing) return null;
      if (existing.accountType === 'buyer') return null;
      if (existing.verificationStatus !== 'unverified' && existing.verificationStatus !== 'rejected') return null;
      const next: StoredUser = {
        ...existing,
        verificationStatus: 'pending',
        verificationDocKey: input.verificationDocKey,
        verificationDocType: input.verificationDocType,
        verificationSubmittedAt: input.submittedAt,
      };
      if (input.fssaiNumber !== undefined) next.fssaiNumber = input.fssaiNumber;
      if (input.registrationId !== undefined) next.registrationId = input.registrationId;
      if (input.registrationKind !== undefined) next.registrationKind = input.registrationKind;
      delete next.verificationNote;
      users.set(id, next);
      return clone(next);
    },

    async decideVerification(id, decision) {
      const existing = users.get(id);
      if (!existing || existing.verificationStatus !== 'pending') return null;
      const next: StoredUser = { ...existing, verificationStatus: decision.status };
      if (decision.status === 'verified') {
        next.verifiedAt = decision.at;
        delete next.verificationNote;
      } else {
        next.verificationNote = decision.note;
      }
      users.set(id, next);
      return clone(next);
    },

    async listPendingVerification(limit) {
      return [...users.values()]
        .filter((u) => u.verificationStatus === 'pending')
        .sort((a, b) => (a.verificationSubmittedAt ?? '').localeCompare(b.verificationSubmittedAt ?? ''))
        .slice(0, limit)
        .map(clone);
    },

    async verifyViaGoogle(id) {
      const existing = users.get(id);
      if (!existing || existing.deletedAt) return null;
      if (!existing.emailVerified) {
        existing.emailVerified = true;
        existing.passwordHash = null;
        existing.tokenVersion += 1;
      }
      return clone(existing);
    },
  };

  const codes = new Map<string, OneTimeCode>();

  const codeRepo: CodeRepository = {
    async issue({ userId, purpose, codeHash, expiresAt, nowIso }) {
      for (const code of codes.values()) {
        if (code.userId === userId && code.purpose === purpose && !code.consumedAt) code.consumedAt = nowIso;
      }
      const code: OneTimeCode = { id: randomUUID(), userId, purpose, codeHash, attempts: 0, expiresAt, createdAt: nowIso };
      codes.set(code.id, code);
      return clone(code);
    },

    async countIssuedSince(userId, purpose, sinceIso) {
      return [...codes.values()].filter((c) => c.userId === userId && c.purpose === purpose && c.createdAt >= sinceIso)
        .length;
    },

    async recordAttempt(userId, purpose, nowIso, maxAttempts) {
      const live = [...codes.values()]
        .filter(
          (c) =>
            c.userId === userId &&
            c.purpose === purpose &&
            !c.consumedAt &&
            c.expiresAt > nowIso &&
            c.attempts < maxAttempts
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!live) return null;
      live.attempts += 1;
      return clone(live);
    },

    async consume(userId, id, nowIso) {
      const code = codes.get(id);
      if (!code || code.userId !== userId || code.consumedAt) return false;
      code.consumedAt = nowIso;
      return true;
    },
  };

  const sessions = new Map<string, Session>();

  const sessionRepo: SessionRepository = {
    async create({ userId, refreshHash, expiresAt, userAgent, nowIso }) {
      const session: Session = {
        id: randomUUID(),
        userId,
        refreshHash,
        ...(userAgent ? { userAgent } : {}),
        createdAt: nowIso,
        lastUsedAt: nowIso,
        expiresAt,
      };
      sessions.set(session.id, session);
      return clone(session);
    },

    async rotate(oldHash, newHash, nowIso, expiresAt) {
      const live = [...sessions.values()].find(
        (s) => s.refreshHash === oldHash && !s.revokedAt && s.expiresAt > nowIso
      );
      if (!live) return null;
      live.previousHash = oldHash;
      live.refreshHash = newHash;
      live.lastUsedAt = nowIso;
      live.expiresAt = expiresAt;
      return clone(live);
    },

    async findByPreviousHash(hash) {
      const found = [...sessions.values()].find((s) => s.previousHash === hash);
      return found ? clone(found) : null;
    },

    async revokeByHash(hash, nowIso) {
      for (const s of sessions.values()) if (s.refreshHash === hash && !s.revokedAt) s.revokedAt = nowIso;
    },

    async revoke(userId, id, nowIso) {
      const s = sessions.get(id);
      if (s && s.userId === userId && !s.revokedAt) s.revokedAt = nowIso;
    },

    async revokeAllForUser(userId, nowIso) {
      let count = 0;
      for (const s of sessions.values()) {
        if (s.userId === userId && !s.revokedAt) {
          s.revokedAt = nowIso;
          count += 1;
        }
      }
      return count;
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
      // The address is private: kept apart so no read can return it.
      const { pickupAddress, ...rest } = clone(input);
      const listing: Listing = {
        ...rest,
        id: randomUUID(),
        ownerId: owner.id,
        ownerName: owner.name,
        ownerType: owner.accountType,
        remainingQuantity: input.quantity,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      listings.set(listing.id, listing);
      if (pickupAddress) addresses.set(listing.id, pickupAddress);
      return clone(listing);
    },

    async pickupAddress(id) {
      return addresses.get(id) ?? null;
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

    async dueReminders(nowIso, untilIso, limit = 100) {
      return [...claims.values()]
        .filter((c) => c.status === 'accepted' && !c.remindedAt && (c.pickupUntil ?? c.expiresAt) > nowIso && (c.pickupUntil ?? c.expiresAt) <= untilIso)
        .slice(0, limit)
        .map(clone);
    },

    async markReminded(id, nowIso) {
      const c = claims.get(id);
      if (!c || c.remindedAt) return false;
      c.remindedAt = nowIso;
      return true;
    },

    async review(id, claimantId, review) {
      const c = claims.get(id);
      if (!c || c.claimantId !== claimantId || c.status !== 'collected' || c.review) return null;
      c.review = { ...review };
      c.updatedAt = new Date().toISOString();
      return clone(c);
    },
    async ratingFor(ownerId) {
      const stars = [...claims.values()].filter((c) => c.ownerId === ownerId && c.review).map((c) => (c.review as ClaimReview).stars);
      return stars.length ? { average: Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10, count: stars.length } : { average: 0, count: 0 };
    },
    async recentReviews(ownerId, limit) {
      return [...claims.values()]
        .filter((c) => c.ownerId === ownerId && c.review)
        .sort((a, b) => (b.review as ClaimReview).at.localeCompare((a.review as ClaimReview).at))
        .slice(0, limit)
        .map((c) => publicReview(c.review as ClaimReview, c.claimantName));
    },
    async forgetParty(userId, placeholderName) {
      for (const c of claims.values()) {
        if (c.claimantId === userId) {
          c.claimantName = placeholderName;
          delete c.claimantPhone;
        }
        if (c.ownerId === userId) {
          c.ownerName = placeholderName;
          delete c.ownerPhone;
        }
        if (c.claimantId === userId && c.review) delete c.review.comment;
      }
    },

    async expiredOpen(nowIso, limit = 100) {
      return [...claims.values()]
        .filter((c) => (c.status === 'pending' || c.status === 'accepted') && c.expiresAt <= nowIso)
        .slice(0, limit)
        .map(clone);
    },
  };

  const pushSubs = new Map<string, PushSubscriptionRecord>();
  const pushRepo: PushRepository = {
    async upsert(input, nowIso) {
      const existing = [...pushSubs.values()].find((p) => p.endpoint === input.endpoint);
      const record: PushSubscriptionRecord = { ...clone(input), id: existing?.id ?? randomUUID(), createdAt: existing?.createdAt ?? nowIso, lastSentAt: existing?.lastSentAt };
      pushSubs.set(record.id, record);
      return clone(record);
    },
    async remove(userId, endpoint) {
      const found = [...pushSubs.values()].find((p) => p.endpoint === endpoint && p.userId === userId);
      return found ? pushSubs.delete(found.id) : false;
    },
    async listForUser(userId) {
      return [...pushSubs.values()].filter((p) => p.userId === userId).map(clone);
    },
    async near(point, maxKm) {
      return [...pushSubs.values()]
        .map((p) => ({ ...clone(p), distanceKm: haversineKm(point, p.location) }))
        .filter((p) => p.distanceKm <= maxKm)
        .sort((a, b) => a.distanceKm - b.distanceKm);
    },
    async claimSendSlot(id, nowIso, notBeforeIso) {
      const found = pushSubs.get(id);
      if (!found || (found.lastSentAt && found.lastSentAt >= notBeforeIso)) return false;
      found.lastSentAt = nowIso;
      return true;
    },
    async removeEndpoint(endpoint) {
      for (const p of pushSubs.values()) if (p.endpoint === endpoint) pushSubs.delete(p.id);
    },

    async removeForUser(userId) {
      for (const p of pushSubs.values()) if (p.userId === userId) pushSubs.delete(p.id);
    },
  };

  const statsRepo: StatsRepository = {
    async overview(nowIso, sinceIso) {
      const all = [...users.values()];
      const collected = [...claims.values()].filter((c) => c.status === 'collected');
      return {
        accounts: {
          buyer: all.filter((u) => u.accountType === 'buyer').length,
          ngo: all.filter((u) => u.accountType === 'ngo').length,
          business: all.filter((u) => u.accountType === 'business').length,
        },
        pendingVerifications: all.filter((u) => u.verificationStatus === 'pending').length,
        listingsLive: [...listings.values()].filter((l) => l.status === 'active' && l.availableUntil > nowIso).length,
        pickupsToday: collected.filter((c) => (c.collectedAt ?? '') >= sinceIso).length,
        servingsRescued: collected.reduce((n, c) => n + c.quantity, 0),
      };
    },
    async impact(months) {
      const collected = [...claims.values()].filter((c) => c.status === 'collected' && c.collectedAt);
      const kgOf = (c: Claim) => c.quantityKg ?? kgForServings(c.quantity);
      // Latest month whose start is not after the pickup (ISO strings compare in time order).
      const monthOf = (at: string) => [...months].reverse().find((m) => at >= m.fromIso)?.month;
      const byMonth = new Map(months.map((m) => [m.month, 0]));
      for (const c of collected) {
        const m = monthOf(c.collectedAt as string);
        if (m) byMonth.set(m, (byMonth.get(m) ?? 0) + kgOf(c));
      }
      const all = [...users.values()].filter((u) => !u.deletedAt);
      return {
        kg: collected.reduce((n, c) => n + kgOf(c), 0),
        servings: collected.reduce((n, c) => n + c.quantity, 0),
        pickups: collected.length,
        verifiedDonors: all.filter((u) => u.accountType === 'business' && u.verificationStatus === 'verified').length,
        verifiedNgos: all.filter((u) => u.accountType === 'ngo' && u.verificationStatus === 'verified').length,
        byMonth: months.map((m) => ({ month: m.month, kg: byMonth.get(m.month) ?? 0 })),
      };
    },
    async personalImpact(userId, sinceIso) {
      const mine = [...claims.values()].filter((c) => c.status === 'collected' && (c.claimantId === userId || c.ownerId === userId));
      const kgOf = (c: Claim) => c.quantityKg ?? kgForServings(c.quantity);
      return {
        kgSince: mine.filter((c) => (c.collectedAt ?? '') >= sinceIso).reduce((n, c) => n + kgOf(c), 0),
        kgEver: mine.reduce((n, c) => n + kgOf(c), 0),
        servingsEver: mine.reduce((n, c) => n + c.quantity, 0),
        pickupsEver: mine.length,
      };
    },
    async recent(sinceIso) {
      return {
        signups: [...users.values()].map((u) => u.createdAt).filter((at) => at >= sinceIso),
        pickups: [...claims.values()]
          .filter((c) => c.status === 'collected' && c.collectedAt && c.collectedAt >= sinceIso)
          .map((c) => ({ collectedAt: c.collectedAt as string, quantity: c.quantity })),
      };
    },
  };

  const profiles = new Map<string, BusinessProfile>();
  const businessRepo: BusinessRepository = {
    async save(userId, input, nowIso) {
      const saved: BusinessProfile = { ...clone(input), userId, updatedAt: nowIso };
      profiles.set(userId, saved);
      return clone(saved);
    },
    async findOwn(userId) {
      const p = profiles.get(userId);
      return p ? clone(p) : null;
    },
    async findPublic(userId) {
      const p = profiles.get(userId);
      return p ? publicBusiness(clone(p)) : null;
    },
    async search(viewer, radiusKm, query, limit) {
      const q = query.trim().toLowerCase();
      return [...profiles.values()]
        .filter((p) => !q || [p.name, p.area, p.city].some((x) => x.toLowerCase().includes(q)))
        .map((p) => publicBusiness(clone(p), haversineKm(viewer, p.location)))
        .filter((b) => (b.distanceKm as number) <= radiusKm)
        .sort((a, b) => (a.distanceKm as number) - (b.distanceKm as number))
        .slice(0, limit);
    },
    async remove(userId) {
      profiles.delete(userId);
    },
  };

  const counts = new Map<string, number>();
  const usageRepo: UsageRepository = {
    async take(key, day, limit) {
      const k = `${key}|${day}`;
      const n = counts.get(k) ?? 0;
      if (n >= limit) return false;
      counts.set(k, n + 1);
      return true;
    },
    async giveBack(key, day) {
      const k = `${key}|${day}`;
      const n = counts.get(k) ?? 0;
      if (n > 0) counts.set(k, n - 1);
    },
    async used(key, day) {
      return counts.get(`${key}|${day}`) ?? 0;
    },
  };

  return {
    users: userRepo,
    businesses: businessRepo,
    codes: codeRepo,
    sessions: sessionRepo,
    food: foodRepo,
    activity: activityRepo,
    listings: listingRepo,
    claims: claimRepo,
    push: pushRepo,
    stats: statsRepo,
    usage: usageRepo,
    kind: 'memory',
  };
}
