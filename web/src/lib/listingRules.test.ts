import { describe, expect, it } from 'vitest';
import { saleSplit } from './fees';
import { freshness, validateListing, type ListingDraft } from './listingRules';

const now = Date.parse('2026-11-24T12:00:00Z');
const iso = (h: number) => new Date(now + h * 3_600_000).toISOString();
const good: ListingDraft = {
  kind: 'donation',
  title: 'Dal and rice',
  photoCount: 1,
  quantity: 20,
  cookedAt: iso(-1),
  availableUntil: iso(4),
  pickupUntil: iso(3),
  price: 0,
  originalPrice: 0,
  area: 'Sector 15',
  address: 'Shop 4, Sector 15 market',
  location: { lat: 28.4089, lng: 77.3178 },
  checklistDone: true,
};

describe('listing rules', () => {
  it('accepts a complete donation', () => {
    expect(validateListing(good, now)).toEqual({});
  });
  it('needs a photo, a real quantity and the safety checklist', () => {
    const e = validateListing({ ...good, photoCount: 0, quantity: 0, checklistDone: false }, now);
    expect(e).toMatchObject({ photos: 'photosMissing', quantity: 'quantityInvalid', checklist: 'checklistIncomplete' });
  });
  it('safe-until must be in the future and within 24 h of cooking; pickup ends before it', () => {
    expect(validateListing({ ...good, availableUntil: iso(-0.1) }, now).availableUntil).toBe('safeUntilPast');
    expect(validateListing({ ...good, cookedAt: iso(-20), availableUntil: iso(5) }, now).availableUntil).toBe('safeUntilTooLate');
    expect(validateListing({ ...good, pickupUntil: iso(5) }, now).pickupUntil).toBe('pickupInvalid');
  });
  it('a sale needs both prices and at least 40% off', () => {
    const sale = { ...good, kind: 'sale' as const };
    expect(validateListing({ ...sale, price: 0, originalPrice: 100 }, now).price).toBe('priceMissing');
    expect(validateListing({ ...sale, price: 70, originalPrice: 100 }, now).price).toBe('discountTooSmall');
    expect(validateListing({ ...sale, offer: 'combo', offerNote: ' ' }, now).offerNote).toBe('offerNoteMissing');
    expect(validateListing({ ...sale, offer: 'combo', offerNote: 'Dal + 2 roti' }, now).offerNote).toBeUndefined();
    expect(validateListing({ ...sale, offer: 'bogo' }, now).offerNote).toBeUndefined();
    expect(validateListing({ ...sale, price: 60, originalPrice: 100 }, now)).toEqual({});
  });
});

describe('freshness is computed on read', () => {
  it('urgent under 1 h, soon under 3 h, then fresh', () => {
    expect(freshness(iso(0.5), now)).toBe('urgent');
    expect(freshness(iso(2), now)).toBe('soon');
    expect(freshness(iso(5), now)).toBe('fresh');
    expect(freshness(iso(-1), now)).toBe('expired');
  });
});

describe('fees', () => {
  it('10% of a sale, at least ₹5, never more than the sale', () => {
    expect(saleSplit(600)).toEqual({ fee: 60, payout: 540 });
    expect(saleSplit(30)).toEqual({ fee: 5, payout: 25 });
    expect(saleSplit(3)).toEqual({ fee: 3, payout: 0 });
    expect(saleSplit(0)).toEqual({ fee: 0, payout: 0 });
  });
});

describe('pickup point', () => {
  it('is required, never guessed; and must be in India (a swapped pair is refused)', () => {
    const now = Date.parse('2026-11-25T12:00:00.000Z');
    const base = { ...good, cookedAt: new Date(now - 3_600_000).toISOString(), availableUntil: new Date(now + 4 * 3_600_000).toISOString(), pickupUntil: new Date(now + 3 * 3_600_000).toISOString() };
    expect(validateListing({ ...base, location: null }, now).location).toBe('locationMissing');
    expect(validateListing({ ...base, location: { lat: 77.3178, lng: 28.4089 } }, now).location).toBe('locationOutside');
    expect(validateListing(base, now).location).toBeUndefined();
  });
});

describe('live countdown', () => {
  it('counts seconds, and redraws every second only in the last hour', async () => {
    const { timeLeft, tickEvery } = await import('./listingRules');
    const now = Date.parse('2026-11-26T12:00:00.000Z');
    expect(timeLeft('2026-11-26T12:42:07.500Z', now)).toMatchObject({ hours: 0, minutes: 42, seconds: 7 });
    expect(tickEvery(42 * 60_000)).toBe(1000);
    expect(tickEvery(2 * 3_600_000)).toBe(30_000);
    expect(tickEvery(0)).toBe(30_000);
  });
});

describe('units and times on the post form', () => {
  const base = {
    kind: 'donation' as const,
    title: 'Dal rice',
    photoCount: 1,
    quantity: 5,
    cookedAt: new Date(Date.now() - 3_600_000).toISOString(),
    availableUntil: new Date(Date.now() + 4 * 3_600_000).toISOString(),
    pickupUntil: new Date(Date.now() + 3 * 3_600_000).toISOString(),
    price: 0,
    originalPrice: 0,
    area: 'Sector 15',
    address: 'Shop 4, Sector 15',
    location: { lat: 28.4, lng: 77.3 },
    checklistDone: true,
  };
  it('weight and volume need a sensible size; plates do not', () => {
    expect(validateListing({ ...base, unit: 'plate' })).toEqual({});
    expect(validateListing({ ...base, unit: 'g' }).portionSize).toBe('sizeInvalid');
    expect(validateListing({ ...base, unit: 'g', portionSize: 250.5 }).portionSize).toBe('sizeInvalid');
    expect(validateListing({ ...base, unit: 'kg', portionSize: 1.5 })).toEqual({});
    expect(validateListing({ ...base, unit: 'l', portionSize: 0.25 }).portionSize).toBe('sizeInvalid');
  });
  it('cooking time cannot be in the future', () => {
    expect(validateListing({ ...base, cookedAt: new Date(Date.now() + 3_600_000).toISOString() }).cookedAt).toBe('cookedFuture');
  });
});
