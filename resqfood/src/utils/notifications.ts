import { Ionicons } from '@expo/vector-icons';
import { daysUntil, freshnessOf, collectionWindow, windowClosed } from './dates';
import { distanceKm } from './geo';
import { CLAIM_STATUSES } from '../constants/marketplace';
import type { Claim, Coordinates, FoodItem, Listing, NotificationKind, User } from '../types';
import type { NotificationPrefs } from '../store/settingsStore';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Notifications, worked out from what is true right now.
 *
 * They are derived rather than stored, for the same reason freshness is: a
 * saved "your milk expires tomorrow" is wrong the day after it is written,
 * and an inbox full of stale alerts is worse than none. Only the *read*
 * state is persisted, keyed by an id that stays stable while the underlying
 * fact does — so marking one read sticks, and a genuinely new fact (the
 * claim moved on, the date changed) produces a new, unread entry.
 */

export type DerivedNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  icon: IconName;
  tone: 'urgent' | 'warning' | 'good' | 'neutral';
  at: string;
  /** Where tapping it goes. */
  href: string;
};

export function buildNotifications({
  user,
  items,
  claims,
  listings,
  location,
  radiusKm,
  prefs,
}: {
  user: User;
  items: FoodItem[];
  claims: Claim[];
  listings: Listing[];
  location: Coordinates;
  radiusKm: number;
  prefs: NotificationPrefs;
}): DerivedNotification[] {
  const out: DerivedNotification[] = [];

  /* ------------------------------ Expiry ------------------------------ */
  if (prefs.expiry) {
    const urgent = items
      .filter((i) => !i.consumed && freshnessOf(i.expiryDate) !== 'fresh')
      .sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));

    const past = urgent.filter((i) => daysUntil(i.expiryDate) < 0);
    const today = urgent.filter((i) => daysUntil(i.expiryDate) === 0);
    const soon = urgent.filter((i) => daysUntil(i.expiryDate) > 0);

    // Grouped, not one per item. Eleven separate alerts for eleven vegetables
    // is how people learn to ignore notifications.
    if (past.length) {
      out.push({
        id: `expiry:past:${past.map((i) => i.id).join(',')}`,
        kind: 'expiry',
        title: `${past.length} ${past.length === 1 ? 'item is' : 'items are'} past their date`,
        body: `${names(past)}. Have a look before deciding — the packaging matters more than the date.`,
        icon: 'alert-circle-outline',
        tone: 'urgent',
        at: past[0].expiryDate,
        href: '/food/expiring',
      });
    }

    if (today.length) {
      out.push({
        id: `expiry:today:${today.map((i) => i.id).join(',')}`,
        kind: 'expiry',
        title: `${names(today)} ${today.length === 1 ? 'goes' : 'go'} off today`,
        body: 'Worth cooking tonight. Annapurna AI can suggest something built around it.',
        icon: 'alarm-outline',
        tone: 'urgent',
        at: today[0].expiryDate,
        href: '/food/expiring',
      });
    }

    if (soon.length) {
      out.push({
        id: `expiry:soon:${soon.map((i) => i.id).join(',')}`,
        kind: 'expiry',
        title: `${soon.length} ${soon.length === 1 ? 'item needs' : 'items need'} using soon`,
        body: `${names(soon)}. Still plenty good — just do not let it slide.`,
        icon: 'time-outline',
        tone: 'warning',
        at: soon[0].expiryDate,
        href: '/food/expiring',
      });
    }
  }

  /* ---------------------------- Marketplace ---------------------------- */
  if (prefs.marketplace) {
    for (const claim of claims) {
      const isOwner = claim.ownerId === user.id;
      const status = CLAIM_STATUSES[claim.status];

      // A request waiting on the business to answer.
      if (isOwner && claim.status === 'pending') {
        out.push({
          id: `claim:${claim.id}:pending`,
          kind: 'marketplace',
          title: `${claim.claimantName} wants ${claim.quantity} ${claim.unit}`,
          body: `${claim.listingTitle} — ${collectionWindow(claim.availableUntil).toLowerCase()} to confirm.`,
          icon: 'hand-left-outline',
          tone: windowClosed(claim.availableUntil) ? 'urgent' : 'warning',
          at: claim.createdAt,
          href: '/orders',
        });
        continue;
      }

      // The claimant hearing back.
      if (!isOwner && claim.status !== 'pending') {
        out.push({
          id: `claim:${claim.id}:${claim.status}`,
          kind: 'marketplace',
          title: `${claim.listingTitle} — ${status.label.toLowerCase()}`,
          body:
            claim.status === 'accepted'
              ? `${claim.ownerName} confirmed it. ${collectionWindow(claim.availableUntil)} to collect from ${claim.area}.`
              : status.description,
          icon: status.icon,
          tone: status.tone === 'bad' ? 'urgent' : status.tone === 'good' ? 'good' : 'neutral',
          at: claim.updatedAt,
          href: '/orders',
        });
      }
    }
  }

  /* ----------------------------- Donations ----------------------------- */
  if (prefs.donations) {
    const nearbyDonations = listings
      .filter(
        (l) =>
          l.kind === 'donation' &&
          l.status === 'active' &&
          l.ownerId !== user.id &&
          !windowClosed(l.availableUntil) &&
          distanceKm(location, l.location) <= radiusKm
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3);

    for (const listing of nearbyDonations) {
      out.push({
        id: `donation:${listing.id}`,
        kind: 'donation',
        title: `${listing.title} — free nearby`,
        body: `${listing.ownerName}, ${listing.area}. ${collectionWindow(listing.availableUntil)}.`,
        icon: 'heart-outline',
        tone: 'good',
        at: listing.createdAt,
        href: `/listing/${listing.id}`,
      });
    }
  }

  // Urgency first, recency second. Sorting by time alone buries "2 items are
  // past their date" under three donation notices, because an expiry date
  // further in the future sorts as newer — which is exactly backwards.
  const priority: Record<DerivedNotification['tone'], number> = {
    urgent: 0,
    warning: 1,
    good: 2,
    neutral: 3,
  };

  return out.sort(
    (a, b) => priority[a.tone] - priority[b.tone] || b.at.localeCompare(a.at)
  );
}

function names(items: FoodItem[], max = 3): string {
  const list = items.slice(0, max).map((i) => i.name);
  const extra = items.length > max ? ` and ${items.length - max} more` : '';
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}${extra}`;
}
