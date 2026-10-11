import type { ActivityEvent, FoodCategory } from '../types';

/**
 * The figures behind the impact screen.
 *
 * Every number here comes from something the user actually did — marked used,
 * or logged as thrown away. Nothing is estimated, extrapolated or filled in
 * from averages, because a food-waste app that flatters you is worse than no
 * app at all.
 *
 * `added` and `removed` events are counted by neither side: buying something
 * is not saving it, and deleting a row you typed twice is not waste.
 */

export type Period = 'week' | 'month' | 'all';

export const PERIODS: { key: Period; label: string; days: number | null }[] = [
  { key: 'week', label: 'This week', days: 7 },
  { key: 'month', label: 'This month', days: 30 },
  { key: 'all', label: 'All time', days: null },
];

export function withinPeriod(events: ActivityEvent[], period: Period): ActivityEvent[] {
  const days = PERIODS.find((p) => p.key === period)?.days;
  if (!days) return events;
  const cutoff = Date.now() - days * 86_400_000;
  return events.filter((e) => new Date(e.at).getTime() >= cutoff);
}

export type Totals = {
  saved: number;
  wasted: number;
  savedValue: number;
  wastedValue: number;
  /** Share of decided food that was eaten, 0–1. Null when nothing is decided. */
  rescueRate: number | null;
};

export function totals(events: ActivityEvent[]): Totals {
  const saved = events.filter((e) => e.kind === 'consumed');
  const wasted = events.filter((e) => e.kind === 'discarded');
  const decided = saved.length + wasted.length;

  return {
    saved: saved.length,
    wasted: wasted.length,
    savedValue: saved.reduce((sum, e) => sum + (e.price ?? 0), 0),
    wastedValue: wasted.reduce((sum, e) => sum + (e.price ?? 0), 0),
    rescueRate: decided === 0 ? null : saved.length / decided,
  };
}

export type WeekBucket = {
  key: string;
  /** "This week", "Last week", "3 wks ago" — read left to right, oldest first. */
  label: string;
  saved: number;
  wasted: number;
};

/**
 * The last `count` weeks, oldest first.
 *
 * Weeks are counted back from today rather than from Monday, so "this week"
 * always means the last seven days. Calendar weeks would make the newest bar
 * shrink to nothing every Monday morning, which reads as a sudden collapse in
 * activity rather than as a new week starting.
 */
export function byWeek(events: ActivityEvent[], count = 4): WeekBucket[] {
  const now = Date.now();

  return Array.from({ length: count }, (_, i) => {
    const weeksAgo = count - 1 - i;
    const end = now - weeksAgo * 7 * 86_400_000;
    const start = end - 7 * 86_400_000;

    const inWeek = events.filter((e) => {
      const at = new Date(e.at).getTime();
      return at > start && at <= end;
    });

    return {
      key: `w${weeksAgo}`,
      label: weeksAgo === 0 ? 'This week' : weeksAgo === 1 ? 'Last week' : `${weeksAgo} wks ago`,
      saved: inWeek.filter((e) => e.kind === 'consumed').length,
      wasted: inWeek.filter((e) => e.kind === 'discarded').length,
    };
  });
}

export type CategoryWaste = {
  category: FoodCategory;
  count: number;
  value: number;
};

/** What gets thrown out, worst category first. */
export function wasteByCategory(events: ActivityEvent[]): CategoryWaste[] {
  const map = new Map<FoodCategory, CategoryWaste>();

  for (const event of events) {
    if (event.kind !== 'discarded') continue;
    const current = map.get(event.category) ?? { category: event.category, count: 0, value: 0 };
    current.count += 1;
    current.value += event.price ?? 0;
    map.set(event.category, current);
  }

  return [...map.values()].sort((a, b) => b.count - a.count);
}

/**
 * Consecutive days, ending today or yesterday, with at least one item used
 * and nothing thrown away.
 *
 * Allowing it to end yesterday matters: a streak that resets at midnight
 * before you have had breakfast punishes people for the clock rather than for
 * anything they did.
 */
export function currentStreak(events: ActivityEvent[]): number {
  const dayKey = (iso: string) => new Date(iso).toISOString().slice(0, 10);

  const saved = new Set<string>();
  const wasted = new Set<string>();
  for (const event of events) {
    if (event.kind === 'consumed') saved.add(dayKey(event.at));
    if (event.kind === 'discarded') wasted.add(dayKey(event.at));
  }
  if (saved.size === 0) return 0;

  const keyFor = (offset: number) =>
    new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

  // Today not being counted yet is not a broken streak, only an unfinished day.
  let offset = saved.has(keyFor(0)) || wasted.has(keyFor(0)) ? 0 : 1;
  let streak = 0;

  while (saved.has(keyFor(offset)) && !wasted.has(keyFor(offset))) {
    streak += 1;
    offset += 1;
  }

  return streak;
}

/** The single most wasted item name, when one stands out. */
export function worstOffender(events: ActivityEvent[]): { name: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.kind !== 'discarded') continue;
    const key = event.name.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  // One occurrence is an incident, not a pattern worth naming.
  if (ranked.length === 0 || ranked[0][1] < 2) return null;

  const [name, count] = ranked[0];
  return { name: name.charAt(0).toUpperCase() + name.slice(1), count };
}
