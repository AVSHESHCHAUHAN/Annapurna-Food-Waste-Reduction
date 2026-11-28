import { describe, expect, it } from 'vitest';
import { discountPercent, superOffers } from './food';

describe('super offers', () => {
  it('1+1 and combos first, then the biggest discounts; donations and small discounts never', () => {
    const items = [
      { id: 'small', kind: 'sale' as const, price: 70, originalPrice: 150 }, // 53%
      { id: 'big', kind: 'sale' as const, price: 40, originalPrice: 160 }, // 75%
      { id: 'combo', kind: 'sale' as const, price: 99, originalPrice: 180, offer: 'combo' as const }, // 45%, but an offer
      { id: 'free', kind: 'donation' as const, price: 0 },
      { id: 'sixty', kind: 'sale' as const, price: 60, originalPrice: 150 }, // 60%
    ];
    expect(superOffers(items).map((i) => i.id)).toEqual(['combo', 'big', 'sixty']);
    expect(discountPercent(99, 198)).toBe(50);
    expect(discountPercent(99)).toBe(0);
  });
});
