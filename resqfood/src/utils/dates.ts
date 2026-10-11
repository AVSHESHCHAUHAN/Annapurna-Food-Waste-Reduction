import type { FreshnessStatus } from '../types';

/**
 * Expiry maths, in one place.
 *
 * Everything is derived from the stored expiry date rather than saved as a
 * status — a status written into the database would be wrong the next day.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Midnight today, so "days left" counts calendar days, not 24-hour blocks. */
function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Negative when the date has already passed. */
export function daysUntil(isoDate: string, from: Date = new Date()): number {
  const target = startOfDay(new Date(isoDate));
  const today = startOfDay(from);
  return Math.round((target.getTime() - today.getTime()) / MS_PER_DAY);
}

/**
 * How many days ahead counts as "expiring".
 *
 * This is a user setting, and it is held here as a module default rather than
 * threaded through every call site. Freshness is read in a dozen components,
 * most of which have no business knowing about settings; the settings store
 * writes the value once when it changes, and `useInventory` subscribes to it
 * so the screens showing freshness re-render when it does.
 */
export const EXPIRY_LEAD_OPTIONS = [1, 2, 3, 5, 7] as const;
export const DEFAULT_EXPIRY_LEAD_DAYS = 3;

let expiryLeadDays: number = DEFAULT_EXPIRY_LEAD_DAYS;

export function setExpiryLeadDays(days: number): void {
  expiryLeadDays = days;
}

export function getExpiryLeadDays(): number {
  return expiryLeadDays;
}

export function freshnessOf(
  isoDate: string,
  from: Date = new Date(),
  leadDays: number = expiryLeadDays
): FreshnessStatus {
  const days = daysUntil(isoDate, from);
  if (days < 0) return 'expired';
  if (days <= leadDays) return 'expiring';
  return 'fresh';
}

/** Human phrasing for a card: "Expired 2 days ago", "Expires tomorrow". */
export function expiryLabel(isoDate: string, from: Date = new Date()): string {
  const days = daysUntil(isoDate, from);
  if (days < -1) return `Expired ${Math.abs(days)} days ago`;
  if (days === -1) return 'Expired yesterday';
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  if (days <= 6) return `Expires in ${days} days`;
  if (days <= 13) return 'Expires next week';
  return `Expires ${new Date(isoDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

/** Short form for tight spaces: "2d", "today", "-1d". */
export function shortExpiry(isoDate: string, from: Date = new Date()): string {
  const days = daysUntil(isoDate, from);
  if (days === 0) return 'Today';
  if (days < 0) return `${Math.abs(days)}d ago`;
  return `${days}d`;
}

export function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Builds an ISO date N days from today — used by the demo data. */
export function daysFromNow(days: number): string {
  const d = startOfDay(new Date());
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

/** Builds an ISO timestamp N hours from now — used by collection windows. */
export function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}

/**
 * How long is left to collect something.
 *
 * Marketplace windows are hours, not days, so this counts in minutes and
 * hours where the expiry helpers above count in days. It never rounds a
 * closed window up to "closes in 0 min" — once it is gone, it says so.
 */
export function collectionWindow(isoDate: string, from: Date = new Date()): string {
  const minutes = Math.floor((new Date(isoDate).getTime() - from.getTime()) / 60_000);

  if (minutes <= 0) return 'Window closed';
  if (minutes < 60) return `${minutes} min left`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest >= 15 && hours < 6 ? `${hours} hr ${rest} min left` : `${hours} hr left`;
  }

  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
}

/** True once a collection window has closed. */
export function windowClosed(isoDate: string, from: Date = new Date()): boolean {
  return new Date(isoDate).getTime() <= from.getTime();
}

export function greetingFor(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
