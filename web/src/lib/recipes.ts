/**
 * The recipe helper's rules, mirrored from `server/src/config/recipes.ts`
 * (`tests/recipe-lists.test.ts` fails if they differ). The server decides;
 * these only shape the form.
 */
export const ITEM_KINDS = ['leftover', 'vegetable', 'fruit', 'dairy', 'grocery', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const DIETS = ['any', 'veg', 'jain'] as const;
export type Diet = (typeof DIETS)[number];

export const MAX_ITEMS = 15;
export const MAX_NAME = 60;
export const MAX_AMOUNT = 30;
export const MAX_SERVES = 10;

const IST_MS = 330 * 60_000;
/** Today in India, YYYY-MM-DD. */
export const indianToday = (now = new Date()): string => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);

/** Whole days from today to a YYYY-MM-DD date; negative once it has passed. */
export function daysLeft(useBy: string, today = indianToday()): number {
  return Math.round((Date.parse(`${useBy}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Soonest first; items without a date last. Used to show the list in the order the cook should use it. */
export function bySoonest<T extends { useBy?: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.useBy ?? '9999-12-31').localeCompare(b.useBy ?? '9999-12-31'));
}
