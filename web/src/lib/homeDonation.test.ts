import { describe, expect, it } from 'vitest';
import { endOfIndianDay, validateHomeDonation, type HomeDraft } from './homeDonation';

const now = Date.parse('2026-12-01T10:00:00+05:30');
const ok: HomeDraft = {
  title: 'Biscuits and juice packs',
  photoCount: 1,
  quantity: 10,
  weightKg: 2.5,
  bestBefore: '2026-12-20',
  pickupUntil: '2026-12-03T18:00:00+05:30',
  area: 'Sector 15',
  address: 'House 21, Sector 15',
  location: { lat: 28.4, lng: 77.3 },
  checklistDone: true,
};

describe('household donation rules (same as the server)', () => {
  it('a complete donation passes', () => {
    expect(validateHomeDonation(ok, now)).toEqual({});
  });

  it('best-before in India: today is still fine, yesterday is not', () => {
    expect(validateHomeDonation({ ...ok, bestBefore: '2026-12-01', pickupUntil: '2026-12-01T20:00:00+05:30' }, now)).toEqual({});
    expect(validateHomeDonation({ ...ok, bestBefore: '2026-11-30' }, now).bestBefore).toBe('bestBeforePast');
    expect(endOfIndianDay('2026-12-01')).toBe(Date.parse('2026-12-01T23:59:59.999+05:30'));
  });

  it('pickup within 7 days and before the best-before date', () => {
    expect(validateHomeDonation({ ...ok, pickupUntil: '2026-12-09T10:00:00+05:30' }, now).pickupUntil).toBe('pickupInvalid');
    expect(validateHomeDonation({ ...ok, bestBefore: '2026-12-02', pickupUntil: '2026-12-03T10:00:00+05:30' }, now).pickupUntil).toBe('pickupInvalid');
  });

  it('needs a photo, a sensible quantity and weight, the checklist, and a point in India', () => {
    const e = validateHomeDonation({ ...ok, photoCount: 0, quantity: 0, weightKg: 0, checklistDone: false, location: { lat: 77.3, lng: 28.4 } }, now);
    expect(e).toMatchObject({ photos: 'photosMissing', quantity: 'quantityInvalid', weightKg: 'weightInvalid', checklist: 'checklistIncomplete', location: 'locationOutside' });
  });
});
