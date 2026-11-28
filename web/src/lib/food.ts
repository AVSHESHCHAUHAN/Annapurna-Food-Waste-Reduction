/**
 * How the food is made (declared by the business when posting) and the deal
 * types a sale can be. Mirror server/src/types/index.ts (tests/business-lists.test.ts).
 */
export const FOOD_TAGS = ['healthy', 'no_oil', 'low_oil', 'no_maida', 'no_cornflour', 'jain', 'no_onion_garlic', 'high_protein', 'sugar_free'] as const;
export type FoodTag = (typeof FOOD_TAGS)[number];
export const OFFERS = ['bogo', 'combo'] as const;
export type Offer = (typeof OFFERS)[number];

/** How much off the original price, 0–100 (0 when there is no original price). */
export const discountPercent = (price: number, originalPrice?: number) =>
  originalPrice && originalPrice > price ? Math.round((1 - price / originalPrice) * 100) : 0;

/**
 * Super offers: 1+1 and combos first, then sales at least this much off,
 * biggest discount first.
 */
export const SUPER_DISCOUNT = 60;
export function superOffers<T extends { kind: 'donation' | 'sale'; offer?: Offer; price: number; originalPrice?: number }>(items: T[]): T[] {
  return items
    .filter((l) => l.kind === 'sale' && (l.offer || discountPercent(l.price, l.originalPrice) >= SUPER_DISCOUNT))
    .sort((a, b) => Number(!!b.offer) - Number(!!a.offer) || discountPercent(b.price, b.originalPrice) - discountPercent(a.price, a.originalPrice));
}
