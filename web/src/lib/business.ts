/**
 * A business's details as the app shows and edits them. The lists mirror
 * server/src/types/index.ts (tests/business-lists.test.ts fails if they drift).
 */
export const BUSINESS_TYPES = [
  "restaurant",
  "cloud_kitchen",
  "cafe",
  "bakery",
  "sweet_shop",
  "caterer",
  "hotel",
  "hostel_mess",
  "canteen",
  "other",
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];
export const CUISINES = [
  "north_indian",
  "south_indian",
  "chinese",
  "mughlai",
  "street_food",
  "continental",
  "italian",
  "bakery",
  "sweets",
  "thali",
  "beverages",
  "healthy",
] as const;
export type Cuisine = (typeof CUISINES)[number];
export const BUSINESS_FEATURES = [
  "pure_veg",
  "jain",
  "bulk_orders",
  "party_orders",
  "packed_meals",
  "home_style",
] as const;
export type BusinessFeature = (typeof BUSINESS_FEATURES)[number];
export const PAYMENT_OPTIONS = ["upi", "cash", "card"] as const;
export type PaymentOption = (typeof PAYMENT_OPTIONS)[number];
export const WEEKDAYS = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type DayHours =
  | { closed: true }
  | { closed: false; open: string; close: string };
export type Hours = Record<Weekday, DayHours>;

const IST_MS = 330 * 60_000;
const minutes = (clock: string) =>
  Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** India's weekday and minute of the day for an instant. */
function indianClock(now: Date): { day: Weekday; minute: number } {
  const local = new Date(now.getTime() + IST_MS);
  // getUTCDay: 0 = Sunday.
  const day = WEEKDAYS[(local.getUTCDay() + 6) % 7] as Weekday;
  return { day, minute: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/**
 * Open right now (India time)? Hours that close before they open run past
 * midnight: Saturday 18:00–02:00 is open at 01:00 on Sunday.
 */
export function isOpenNow(hours: Hours, now = new Date()): boolean {
  const { day, minute } = indianClock(now);
  const today = hours[day];
  if (!today.closed) {
    const [open, close] = [minutes(today.open), minutes(today.close)];
    if (close > open ? minute >= open && minute < close : minute >= open)
      return true;
  }
  const yesterday = hours[WEEKDAYS[(WEEKDAYS.indexOf(day) + 6) % 7] as Weekday];
  if (
    !yesterday.closed &&
    minutes(yesterday.close) < minutes(yesterday.open) &&
    minute < minutes(yesterday.close)
  )
    return true;
  return false;
}

/** Today's hours (India time), for "Open today 10:00–22:30". */
export const todaysHours = (hours: Hours, now = new Date()): DayHours =>
  hours[indianClock(now).day];

/** A GSTIN's check character, as the server checks it (base 36, weights 1 and 2). */
export function isGstin(raw: string): boolean {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const g = raw.trim().toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const p = chars.indexOf(g[i] as string) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return chars[(36 - (sum % 36)) % 36] === g[14];
}
