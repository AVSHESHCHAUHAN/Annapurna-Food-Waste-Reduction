import { KG_PER_MEAL, KG_PER_PIECE } from './impact.js';

/**
 * How food is sold or given: ONE place (mirrored in `web/src/lib/units.ts`,
 * checked by `tests/unit-lists.test.ts` in the web app).
 *
 * A listing is a number of portions (`quantity`), each one `unit`, and for
 * weight and volume each portion has a size (`portionSize`): "6 × 500 g",
 * "2 × 1 L", "20 plates". The price is per portion. People reserve whole
 * portions, so reserving stays one atomic whole-number decrement.
 *
 * Older listings say 'servings' (cooked food before units) or 'items'
 * (household packs); both are still read, never offered for new posts.
 */
export const PORTION_UNITS = ['plate', 'piece', 'g', 'kg', 'ml', 'l'] as const;
export type PortionUnit = (typeof PORTION_UNITS)[number];

/** Units whose portions have a size. Limits: [smallest, largest] size of one portion. */
export const SIZE_LIMITS: Record<'g' | 'kg' | 'ml' | 'l', readonly [number, number]> = {
  g: [10, 10000],
  kg: [0.1, 50],
  ml: [10, 10000],
  l: [0.1, 50],
};
export const isSized = (unit: string): unit is keyof typeof SIZE_LIMITS => unit in SIZE_LIMITS;

/**
 * Kilograms of food in `count` portions, for impact. Weight is exact;
 * a litre counts as a kilogram (close enough for food, and said so);
 * a plate or a legacy serving is a meal (KG_PER_MEAL); a piece is a rough
 * KG_PER_PIECE.
 */
export function kgForPortions(unit: string, size: number | undefined, count: number): number {
  const s = size ?? 1;
  const kg =
    unit === 'g' || unit === 'ml' ? (count * s) / 1000 : unit === 'kg' || unit === 'l' ? count * s : unit === 'piece' ? count * KG_PER_PIECE : count * KG_PER_MEAL;
  return Math.round(kg * 1000) / 1000;
}
