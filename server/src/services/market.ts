import { randomInt } from 'node:crypto';
import { PORTION_UNITS, SIZE_LIMITS, isSized, kgForPortions } from '../config/units.js';
import { check, type Action } from '../config/permissions.js';
import { DUPLICATE_OPEN_CLAIM, type Repositories } from '../db/repositories.js';
import type { Allergen, Claim, Coordinates, FoodTag, FoodType, Listing, ListingKind, Offer, StoredUser, Temperature } from '../types/index.js';
import { FOOD_TAGS } from '../types/index.js';
import { ApiError } from '../utils/errors.js';

/**
 * Posting and claiming food (phase 2-4, first version 2026-11-24).
 * Concurrency follows CLAUDE.md exactly: one atomic reserve, then the claim;
 * if the claim cannot be written, the stock goes back in `catch`; giving stock
 * back only after winning the claim's own guarded status change.
 */
export type MarketDeps = {
  repos: Repositories;
  now: () => Date;
  /** Runs after a listing is saved and answered (nearby-food alerts). Never awaited by the poster. */
  onPosted?: (listing: Listing) => void;
  /** Something happened to an order that someone should hear about (push). Never awaited. */
  onOrderEvent?: (event: OrderEvent) => void;
};

/** Who is told: the business for 'reserved' and 'cancelledByClaimant'; the claimant otherwise. */
export type OrderEvent =
  | { kind: 'reserved'; claim: Claim }
  | { kind: 'cancelledByClaimant'; claim: Claim }
  | { kind: 'cancelledForClaimant'; claim: Claim; why: 'withdrawn' | 'expired' }
  | { kind: 'reminder'; claim: Claim }
  /** The claimant refused the food at pickup; `takenDown` when it was a safety reason. */
  | { kind: 'refused'; claim: Claim; takenDown: boolean };

/** The "pickup closes soon" reminder goes this long before the deadline. */
export const REMIND_BEFORE_MINUTES = 30;

export const RADII = [3, 5, 8, 11, 14] as const;
/** Cooked food is never offered more than this long after cooking. */
const MAX_HOURS_AFTER_COOKING = 24;
/** A sale is at least this much off the original price. */
const MIN_SALE_DISCOUNT = 0.4;
export const PHOTO_PATH = /^\/v1\/media\/photos\/[0-9a-f-]{36}\.(?:jpg|png)$/;
const ALLERGENS: readonly Allergen[] = ['nuts', 'dairy', 'gluten', 'soy', 'seafood'];

export type ListingInput = {
  kind: ListingKind;
  title: string;
  description?: string;
  foodType: FoodType;
  allergens?: unknown;
  temperature: Temperature;
  packed: boolean;
  quantity: number;
  /** One of PORTION_UNITS; missing = 'servings' (clients from before units). */
  unit?: string;
  /** Weight and volume units only: the size of one portion. */
  portionSize?: number;
  price: number;
  originalPrice?: number;
  cookedAt: string;
  availableUntil: string;
  pickupUntil: string;
  area: string;
  address: string;
  location: Coordinates;
  photos?: unknown;
  tags?: unknown;
  offer?: Offer;
  offerNote?: string;
};

function refuse(user: StoredUser, action: Action): void {
  const result = check(user, action);
  if (!result.ok) throw new ApiError("You can't do this yet.", result.reason === 'not_signed_in' ? 401 : 403, undefined, result.reason);
}

/**
 * A list from the request, bounded BEFORE anything is checked item by item.
 * No z.array in the server until zod 4 (CLAUDE.md, zod advisory).
 */
function boundedList(value: unknown, max: number, field: string): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw ApiError.badRequest(`At most ${max} ${field}.`, field);
  return value;
}

export async function postListing(deps: MarketDeps, user: StoredUser, input: ListingInput): Promise<Listing> {
  refuse(user, input.kind === 'sale' ? 'post_sale' : 'post_donation');
  const now = deps.now().getTime();

  const photos = boundedList(input.photos, 4, 'photos');
  if (photos.length < 1 || !photos.every((p) => typeof p === 'string' && PHOTO_PATH.test(p))) {
    throw ApiError.badRequest('Add 1 to 4 photos, uploaded first.', 'photos');
  }
  const allergens = input.allergens === undefined ? [] : boundedList(input.allergens, ALLERGENS.length, 'allergens');
  if (!allergens.every((a) => ALLERGENS.includes(a as Allergen)) || new Set(allergens).size !== allergens.length) {
    throw ApiError.badRequest('Unknown allergen.', 'allergens');
  }

  const cooked = Date.parse(input.cookedAt);
  const safe = Date.parse(input.availableUntil);
  const pickup = Date.parse(input.pickupUntil);
  if (!(safe > now)) throw ApiError.badRequest('Safe-until has already passed.', 'availableUntil');
  if (safe - cooked > MAX_HOURS_AFTER_COOKING * 3_600_000) throw ApiError.badRequest('At most 24 hours after cooking.', 'availableUntil');
  if (!(pickup > now) || pickup > safe) throw ApiError.badRequest('Pickup must end in the future, before safe-until.', 'pickupUntil');

  const tags = input.tags === undefined ? [] : boundedList(input.tags, FOOD_TAGS.length, 'tags');
  if (!tags.every((t) => (FOOD_TAGS as readonly string[]).includes(t as string)) || new Set(tags).size !== tags.length) {
    throw ApiError.badRequest('Unknown food tag.', 'tags');
  }
  if (tags.includes('no_oil') && tags.includes('low_oil')) throw ApiError.badRequest('Choose "no oil" or "low oil", not both.', 'tags');
  const offerNote = input.offerNote?.trim() || undefined;
  if (input.offer && input.kind !== 'sale') throw ApiError.badRequest('Offers are for food on sale.', 'offer');
  if (input.offer === 'combo' && (!offerNote || offerNote.length < 3)) throw ApiError.badRequest('Say what is in the combo.', 'offerNote');

  const unit = input.unit ?? 'servings';
  if (input.unit !== undefined && !(PORTION_UNITS as readonly string[]).includes(input.unit)) throw ApiError.badRequest('Unknown unit.', 'unit');
  let portionSize: number | undefined;
  if (isSized(unit)) {
    const [min, max] = SIZE_LIMITS[unit];
    const size = input.portionSize;
    // Whole grams and millilitres; kilograms and litres to one decimal (0.5 kg, 1.5 L).
    const tidy = unit === 'g' || unit === 'ml' ? Number.isInteger(size) : typeof size === 'number' && Math.round(size * 10) === size * 10;
    if (typeof size !== 'number' || !tidy || size < min || size > max) throw ApiError.badRequest('Say how big each portion is.', 'portionSize');
    portionSize = size;
  } else if (input.portionSize !== undefined) {
    throw ApiError.badRequest('Plates and pieces have no size.', 'portionSize');
  }

  if (input.kind === 'sale') {
    if (!(input.price > 0) || !input.originalPrice) throw ApiError.badRequest('A sale needs both prices.', 'price');
    if (input.price > input.originalPrice * (1 - MIN_SALE_DISCOUNT)) throw ApiError.badRequest('At least 40% off.', 'price');
  } else if (input.price !== 0) {
    throw ApiError.badRequest('A donation is free.', 'price');
  }

  return deps.repos.listings.create(
    { id: user.id, name: user.businessName || user.name, accountType: user.accountType },
    {
      title: input.title,
      description: input.description,
      category: 'other',
      quantity: input.quantity,
      unit,
      ...(portionSize !== undefined ? { portionSize } : {}),
      kind: input.kind,
      price: input.kind === 'sale' ? input.price : 0,
      originalPrice: input.kind === 'sale' ? input.originalPrice : undefined,
      location: input.location,
      area: input.area,
      fulfilment: 'pickup',
      availableUntil: new Date(safe).toISOString(),
      imageUrl: photos[0] as string,
      foodType: input.foodType,
      allergens: allergens as Allergen[],
      temperature: input.temperature,
      packed: input.packed,
      cookedAt: new Date(cooked).toISOString(),
      pickupUntil: new Date(pickup).toISOString(),
      photos: photos as string[],
      ...(tags.length ? { tags: tags as FoodTag[] } : {}),
      ...(input.offer ? { offer: input.offer, ...(offerNote ? { offerNote } : {}) } : {}),
      pickupAddress: input.address,
    }
  );
}

/** At most this many live donations per household (spam, and a fair share of NGOs' time). */
export const HOME_LIVE_LIMIT = 5;
/** A household's pickup window: at most this long from posting. */
const HOME_PICKUP_DAYS = 7;
const IST_MS = 330 * 60_000;

export type HomeDonationInput = {
  itemKind: 'packaged' | 'grocery';
  title: string;
  description?: string;
  foodType: FoodType;
  quantity: number;
  weightKg: number;
  bestBefore: string;
  pickupUntil: string;
  sealed: boolean;
  area: string;
  address: string;
  location: Coordinates;
  photos?: unknown;
};

/**
 * A household gives sealed packaged food or dry groceries to verified NGOs:
 * always free, never home-cooked. The printed best-before date must not have
 * passed (India's calendar) and the pickup must end by then, within 7 days.
 */
export async function postHomeDonation(deps: MarketDeps, user: StoredUser, input: HomeDonationInput): Promise<Listing> {
  refuse(user, 'post_home_donation');
  const now = deps.now().getTime();
  if (!input.sealed) throw ApiError.badRequest('Only sealed, unopened packs can be donated.', 'sealed');

  const photos = boundedList(input.photos, 4, 'photos');
  if (photos.length < 1 || !photos.every((p) => typeof p === 'string' && PHOTO_PATH.test(p))) {
    throw ApiError.badRequest('Add 1 to 4 photos, uploaded first.', 'photos');
  }

  // The last moment of the best-before day, in India.
  const bestBeforeEnd = Date.parse(`${input.bestBefore}T23:59:59.999Z`) - IST_MS;
  if (!Number.isFinite(bestBeforeEnd) || bestBeforeEnd <= now) throw new ApiError('This is past its best-before date.', 400, 'bestBefore', 'past_best_before');
  if (bestBeforeEnd > now + 2 * 366 * 86_400_000) throw ApiError.badRequest('Check the best-before date.', 'bestBefore');
  const pickup = Date.parse(input.pickupUntil);
  if (!(pickup > now) || pickup > now + HOME_PICKUP_DAYS * 86_400_000 || pickup > bestBeforeEnd) {
    throw new ApiError('Pickup must end within 7 days, before the best-before date.', 400, 'pickupUntil', 'pickup_invalid');
  }

  const live = (await deps.repos.listings.listByOwner(user.id)).filter((l) => l.status === 'active' && Date.parse(l.availableUntil) > now);
  if (live.length >= HOME_LIVE_LIMIT) throw new ApiError(`At most ${HOME_LIVE_LIMIT} donations at a time.`, 429, undefined, 'too_many_live');

  const until = new Date(pickup).toISOString();
  return deps.repos.listings.create(
    // A person, not a shop: only their first name is shown on the listing.
    { id: user.id, name: user.name.trim().split(/\s+/)[0] || user.name, accountType: user.accountType },
    {
      title: input.title,
      description: input.description,
      category: 'other',
      quantity: input.quantity,
      unit: 'items',
      kind: 'donation',
      price: 0,
      location: input.location,
      area: input.area,
      fulfilment: 'pickup',
      // The listing is offered until its pickup closes; the pack itself is good until bestBefore.
      availableUntil: until,
      pickupUntil: until,
      imageUrl: photos[0] as string,
      foodType: input.foodType,
      allergens: [],
      temperature: 'room',
      packed: true,
      cookedAt: new Date(now).toISOString(),
      photos: photos as string[],
      itemKind: input.itemKind,
      bestBefore: input.bestBefore,
      weightKg: input.weightKg,
      pickupAddress: input.address,
    }
  );
}

/**
 * No-shows: cancels every open claim whose pickup deadline has passed and
 * gives its servings back. Each claim's own guarded status change goes first
 * and only its winner releases stock, so a sweep racing a cancel (or another
 * sweep) can never give the same servings back twice. Returns how many.
 */
export async function sweepExpiredClaims(deps: Pick<MarketDeps, 'repos' | 'now' | 'onOrderEvent'>): Promise<number> {
  const now = deps.now();
  const nowIso = now.toISOString();
  let swept = 0;
  for (const claim of await deps.repos.claims.expiredOpen(nowIso)) {
    const won = await deps.repos.claims.transition(claim.id, { from: ['pending', 'accepted'] }, { status: 'cancelled' });
    if (!won) continue;
    await deps.repos.listings.release(claim.listingId, claim.quantity);
    deps.onOrderEvent?.({ kind: 'cancelledForClaimant', claim: won, why: 'expired' });
    swept += 1;
  }
  // "Pickup closes soon": once per claim (a guarded update), so two sweeps never both send.
  const soon = new Date(now.getTime() + REMIND_BEFORE_MINUTES * 60_000).toISOString();
  for (const claim of await deps.repos.claims.dueReminders(nowIso, soon)) {
    if (await deps.repos.claims.markReminded(claim.id, nowIso)) deps.onOrderEvent?.({ kind: 'reminder', claim });
  }
  return swept;
}

const pickupCode = () => String(randomInt(0, 10_000)).padStart(4, '0');

export async function claimListing(deps: MarketDeps, user: StoredUser, listingId: string, quantity: number): Promise<Claim> {
  const listing = await deps.repos.listings.findById(listingId);
  if (!listing) throw ApiError.notFound('That food is no longer listed.');
  refuse(user, listing.kind === 'donation' ? 'claim_donation' : 'buy_sale');
  if (listing.ownerId === user.id) throw new ApiError("You can't claim your own food.", 403, undefined, 'wrong_role');

  const nowIso = deps.now().toISOString();
  // ONE atomic conditional update: active, enough left, not expired.
  const reserved = await deps.repos.listings.reserve(listing.id, quantity, nowIso);
  if (!reserved) throw new ApiError('Not that much is left any more.', 409, undefined, 'not_enough_left');

  let claim: Claim;
  try {
    claim = await deps.repos.claims.create({
      listingId: listing.id,
      listingTitle: listing.title,
      listingKind: listing.kind,
      claimantId: user.id,
      claimantName: user.businessName || user.name,
      ownerId: listing.ownerId,
      ownerName: listing.ownerName,
      area: listing.area,
      fulfilment: listing.fulfilment,
      quantity,
      unit: listing.unit,
      ...(listing.portionSize !== undefined ? { portionSize: listing.portionSize } : {}),
      total: listing.price * quantity,
      ...(listing.kind === 'sale' && listing.originalPrice ? { originalTotal: listing.originalPrice * quantity } : {}),
      availableUntil: listing.availableUntil,
      expiresAt: listing.pickupUntil ?? listing.availableUntil,
      photo: listing.photos?.[0] ?? listing.imageUrl,
      pickupUntil: listing.pickupUntil ?? listing.availableUntil,
    });
  } catch (err) {
    // The claim was not written: the stock goes back (CLAUDE.md).
    await deps.repos.listings.release(listing.id, quantity);
    if (err instanceof ApiError && err.message === DUPLICATE_OPEN_CLAIM) {
      throw new ApiError(DUPLICATE_OPEN_CLAIM, 409, undefined, 'already_claimed');
    }
    throw err;
  }

  // First come, first served: the reservation is the acceptance. The private
  // address and the handover code are written in the same guarded update.
  const [address, owner] = await Promise.all([deps.repos.listings.pickupAddress(listing.id), deps.repos.users.findById(listing.ownerId)]);
  const accepted = await deps.repos.claims.transition(
    claim.id,
    { from: ['pending'], claimantId: user.id },
    {
      status: 'accepted',
      pickupCode: pickupCode(),
      pickupAddress: address ?? listing.area,
      pickupLocation: listing.location,
      ownerPhone: owner?.phone,
      claimantPhone: user.phone,
    }
  );
  if (accepted) deps.onOrderEvent?.({ kind: 'reserved', claim: accepted });
  return accepted ?? claim;
}

/** The business types the code the claimant shows. One guarded update. */
export async function collect(deps: MarketDeps, owner: StoredUser, claimId: string, code: string): Promise<Claim> {
  // The quantity never changes after reserving, so reading it first is safe:
  // the guarded update below still decides (right owner, right code, still open).
  const claim = await deps.repos.claims.findFor(owner.id, claimId);
  if (!claim) throw new ApiError("That code doesn't match.", 400, 'code', 'code_wrong');
  // Packs and groceries carry their own weight (the donor's estimate); cooked food counts servings.
  const listing = await deps.repos.listings.findById(claim.listingId);
  const quantityKg =
    listing?.weightKg && listing.quantity > 0
      ? Math.round(((listing.weightKg * claim.quantity) / listing.quantity) * 1000) / 1000
      : kgForPortions(claim.unit, claim.portionSize, claim.quantity);
  const done = await deps.repos.claims.transition(
    claimId,
    { from: ['accepted'], ownerId: owner.id, pickupCode: code },
    { status: 'collected', collectedAt: deps.now().toISOString(), quantityKg }
  );
  if (!done) throw new ApiError("That code doesn't match.", 400, 'code', 'code_wrong');
  return done;
}

/** The claimant changes their mind: win the claim's change, then give the stock back. */
/**
 * The owner withdraws a listing. It goes, and every open reservation on it
 * is cancelled (each by its own guarded change), so nobody travels for food
 * that is no longer offered. No new reservation can start: reserving needs
 * the listing, which is already gone.
 */
export async function withdrawListing(deps: Pick<MarketDeps, 'repos' | 'onOrderEvent'>, ownerId: string, listingId: string) {
  const removed = await deps.repos.listings.removeForOwner(ownerId, listingId);
  if (!removed) return null;
  for (const c of await deps.repos.claims.listFor(ownerId)) {
    if (c.listingId !== listingId || c.ownerId !== ownerId || (c.status !== 'pending' && c.status !== 'accepted')) continue;
    const won = await deps.repos.claims.transition(c.id, { from: ['pending', 'accepted'], ownerId }, { status: 'cancelled' });
    if (won) deps.onOrderEvent?.({ kind: 'cancelledForClaimant', claim: won, why: 'withdrawn' });
  }
  return removed;
}

export async function cancelClaim(deps: MarketDeps, claimant: StoredUser, claimId: string): Promise<Claim> {
  const cancelled = await deps.repos.claims.transition(claimId, { from: ['pending', 'accepted'], claimantId: claimant.id }, { status: 'cancelled' });
  if (!cancelled) throw new ApiError('That pickup can no longer be cancelled.', 409, undefined, 'not_reserved');
  await deps.repos.listings.release(cancelled.listingId, cancelled.quantity);
  deps.onOrderEvent?.({ kind: 'cancelledByClaimant', claim: cancelled });
  return cancelled;
}

/** What the business sees: never the claimant's code (they type it at handover). */
export function forOwner(claim: Claim): Claim {
  const { pickupCode, ...rest } = claim;
  void pickupCode;
  return rest as Claim;
}
