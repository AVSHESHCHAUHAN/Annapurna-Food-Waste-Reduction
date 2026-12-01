import { KG_PER_MEAL, KG_PER_PIECE } from './impact';

/**
 * How food is sold or given, mirrored from `server/src/config/units.ts`
 * (`tests/unit-lists.test.ts` fails if they differ). A listing is a number of
 * portions; weight and volume portions have a size ("6 × 500 g"); the price
 * is per portion. Older listings say 'servings' (cooked) or 'items' (packs).
 */
export const PORTION_UNITS = ['plate', 'piece', 'g', 'kg', 'ml', 'l'] as const;
export type PortionUnit = (typeof PORTION_UNITS)[number];

export const SIZE_LIMITS: Record<'g' | 'kg' | 'ml' | 'l', readonly [number, number]> = {
  g: [10, 10000],
  kg: [0.1, 50],
  ml: [10, 10000],
  l: [0.1, 50],
};
export const isSized = (unit: string | undefined): unit is keyof typeof SIZE_LIMITS => !!unit && unit in SIZE_LIMITS;

/** Quick sizes offered on the form, per unit. */
export const QUICK_SIZES: Record<keyof typeof SIZE_LIMITS, number[]> = {
  g: [100, 250, 500],
  kg: [0.5, 1, 2],
  ml: [200, 250, 500],
  l: [0.5, 1, 2],
};

/** Is this a valid size for one portion (same rule as the server)? */
export function sizeOk(unit: keyof typeof SIZE_LIMITS, size: number): boolean {
  const [min, max] = SIZE_LIMITS[unit];
  const tidy = unit === 'g' || unit === 'ml' ? Number.isInteger(size) : Math.round(size * 10) === size * 10;
  return Number.isFinite(size) && tidy && size >= min && size <= max;
}

/** "500 g", "1.5 kg", "250 ml", "1 L". Numbers stay in Latin digits, like prices. */
export function sizeLabel(unit: keyof typeof SIZE_LIMITS, size: number): string {
  return `${String(size)} ${unit === 'l' ? 'L' : unit}`;
}

/** Kilograms in `count` portions (test mode; the server computes the real figure). */
export function kgForPortions(unit: string | undefined, size: number | undefined, count: number): number {
  const s = size ?? 1;
  const kg =
    unit === 'g' || unit === 'ml' ? (count * s) / 1000 : unit === 'kg' || unit === 'l' ? count * s : unit === 'piece' ? count * KG_PER_PIECE : count * KG_PER_MEAL;
  return Math.round(kg * 1000) / 1000;
}
