/** India has one time zone, UTC+5:30, and no daylight saving. */
const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** Midnight today in India, as an ISO instant. */
export function startOfIndianDay(now: Date): string {
  const local = new Date(now.getTime() + IST_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST_MS).toISOString();
}

export type DayCount = {
  /** The Indian calendar day, YYYY-MM-DD. */
  day: string;
  signups: number;
  pickups: number;
  servings: number;
};

/**
 * The admin's last 7 days (today last), by Indian calendar day: new
 * accounts, pickups and the servings in them. Anything older is ignored.
 */
export function lastSevenIndianDays(signups: string[], pickups: { collectedAt: string; quantity: number }[], now: Date): DayCount[] {
  const today = Date.parse(startOfIndianDay(now));
  const first = today - 6 * DAY_MS;
  const days: DayCount[] = Array.from({ length: 7 }, (_, i) => ({
    day: new Date(first + i * DAY_MS + IST_MS).toISOString().slice(0, 10),
    signups: 0,
    pickups: 0,
    servings: 0,
  }));
  const slot = (iso: string) => {
    const at = Date.parse(iso);
    if (Number.isNaN(at) || at < first) return undefined;
    return days[Math.floor((at - first) / DAY_MS)];
  };
  for (const s of signups) {
    const d = slot(s);
    if (d) d.signups += 1;
  }
  for (const p of pickups) {
    const d = slot(p.collectedAt);
    if (d) {
      d.pickups += 1;
      d.servings += p.quantity;
    }
  }
  return days;
}
