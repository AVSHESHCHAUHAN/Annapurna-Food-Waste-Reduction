import type { LatLng } from '../utils/geo';
import { MIN_SALE_DISCOUNT } from './fees';
import { inIndia } from './location';
import { isSized, sizeOk, type PortionUnit } from './units';

/**
 * What a listing must have before it can be posted (docs/SPEC.md §1). The
 * server will check the same again.
 */
export type ListingField =
  | 'title'
  | 'photos'
  | 'quantity'
  | 'portionSize'
  | 'cookedAt'
  | 'availableUntil'
  | 'pickupUntil'
  | 'price'
  | 'originalPrice'
  | 'area'
  | 'address'
  | 'location'
  | 'offerNote'
  | 'checklist';

export type ListingError =
  | 'locationMissing'
  | 'offerNoteMissing'
  | 'locationOutside'
  | 'titleShort'
  | 'photosMissing'
  | 'quantityInvalid'
  | 'sizeInvalid'
  | 'cookedFuture'
  | 'safeUntilPast'
  | 'safeUntilTooLate'
  | 'pickupInvalid'
  | 'priceMissing'
  | 'originalMissing'
  | 'discountTooSmall'
  | 'areaShort'
  | 'addressShort'
  | 'checklistIncomplete';

export type ListingErrors = Partial<Record<ListingField, ListingError>>;

export type ListingDraft = {
  kind: 'donation' | 'sale';
  title: string;
  photoCount: number;
  quantity: number;
  /** One of PORTION_UNITS; weight and volume need a size per portion. */
  unit?: PortionUnit;
  portionSize?: number;
  cookedAt: string;
  availableUntil: string;
  pickupUntil: string;
  price: number;
  originalPrice: number;
  area: string;
  address: string;
  /** The pickup point the business set; never a guess. */
  location: LatLng | null;
  checklistDone: boolean;
  /** Sales only: a combo must say what is in it. */
  offer?: 'bogo' | 'combo';
  offerNote?: string;
};

/** Cooked food is never offered more than this long after cooking. */
export const MAX_HOURS_AFTER_COOKING = 24;
export const MAX_PHOTOS = 4;

export function validateListing(d: ListingDraft, now = Date.now()): ListingErrors {
  const errors: ListingErrors = {};
  if (d.title.trim().length < 3) errors.title = 'titleShort';
  if (d.photoCount < 1) errors.photos = 'photosMissing';
  if (!Number.isInteger(d.quantity) || d.quantity < 1 || d.quantity > 1000) errors.quantity = 'quantityInvalid';
  if (isSized(d.unit) && !sizeOk(d.unit, d.portionSize ?? NaN)) errors.portionSize = 'sizeInvalid';

  const safe = Date.parse(d.availableUntil);
  const cooked = Date.parse(d.cookedAt);
  // A few minutes of slack: "just now" is rounded to the next 5 minutes.
  if (Number.isFinite(cooked) && cooked > now + 10 * 60_000) errors.cookedAt = 'cookedFuture';
  if (!Number.isFinite(safe) || safe <= now) errors.availableUntil = 'safeUntilPast';
  else if (Number.isFinite(cooked) && safe - cooked > MAX_HOURS_AFTER_COOKING * 3_600_000) errors.availableUntil = 'safeUntilTooLate';

  const pickup = Date.parse(d.pickupUntil);
  if (!Number.isFinite(pickup) || pickup <= now || (Number.isFinite(safe) && pickup > safe)) errors.pickupUntil = 'pickupInvalid';

  if (d.kind === 'sale') {
    if (!(d.price > 0)) errors.price = 'priceMissing';
    if (!(d.originalPrice > 0)) errors.originalPrice = 'originalMissing';
    else if (d.price > 0 && d.price > d.originalPrice * (1 - MIN_SALE_DISCOUNT)) errors.price = 'discountTooSmall';
    if (d.offer === 'combo' && (d.offerNote ?? '').trim().length < 3) errors.offerNote = 'offerNoteMissing';
  }

  if (d.area.trim().length < 3) errors.area = 'areaShort';
  if (d.address.trim().length < 5) errors.address = 'addressShort';
  if (!d.location) errors.location = 'locationMissing';
  else if (!inIndia(d.location)) errors.location = 'locationOutside';
  if (!d.checklistDone) errors.checklist = 'checklistIncomplete';
  return errors;
}

/** "3 h 20 min" style parts, for the translated freshness labels. */
export function timeLeft(untilIso: string, now = Date.now()): { hours: number; minutes: number; seconds: number; ms: number } {
  const ms = Math.max(0, Date.parse(untilIso) - now);
  return { hours: Math.floor(ms / 3_600_000), minutes: Math.floor((ms % 3_600_000) / 60_000), seconds: Math.floor((ms % 60_000) / 1000), ms };
}

/** How often a countdown redraws: every second in the last hour, else every 30 s. */
export const tickEvery = (msLeft: number) => (msLeft > 0 && msLeft <= 3_600_000 ? 1000 : 30_000);

/** Freshness from `availableUntil`, on read (rule 3). */
export function freshness(untilIso: string, now = Date.now()): 'expired' | 'urgent' | 'soon' | 'fresh' {
  const ms = Date.parse(untilIso) - now;
  if (ms <= 0) return 'expired';
  if (ms < 60 * 60_000) return 'urgent';
  if (ms < 3 * 60 * 60_000) return 'soon';
  return 'fresh';
}
