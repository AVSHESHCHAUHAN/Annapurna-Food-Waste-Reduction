/**
 * How pickups become kilograms and CO2. The live server is the source of the
 * figures (and sends the factors with them); these copies exist for test mode
 * and must match `server/src/config/impact.ts`.
 *
 *   1 serving ~ 0.4 kg of cooked food.
 *   1 kg of food wasted ~ 2.5 kg CO2-equivalent: FAO (2013), "Food Wastage
 *   Footprint: Impacts on Natural Resources": 3.3 Gt CO2e for 1.3 Gt of food.
 */
export const KG_PER_MEAL = 0.4;
export const CO2_KG_PER_KG_FOOD = 2.5;
/** One piece: a rough working figure (server/src/config/impact.ts). */
export const KG_PER_PIECE = 0.1;

const IST_MS = 330 * 60_000;
export const round1 = (n: number) => Math.round(n * 10) / 10;

/** "YYYY-MM" for this month and the 5 before it, in India's calendar, oldest first. */
export function lastSixMonths(now: Date): string[] {
  const local = new Date(now.getTime() + IST_MS);
  return Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - (5 - i), 1)).toISOString().slice(0, 7));
}

/** The Indian month an instant falls in, "YYYY-MM". */
export const indianMonth = (iso: string) => new Date(Date.parse(iso) + IST_MS).toISOString().slice(0, 7);

/** "Nov" / "नव॰": short month name, read as a calendar month (no time zone shift). */
export function monthLabel(month: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { month: 'short', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
}
