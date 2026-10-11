import type { ListingKind } from '../types/index.js';

/**
 * How long a pending claim holds stock before the sweeper hands it back.
 *
 * A sale is short: the buyer is usually nearby and deciding now. A donation
 * is longer because an NGO has to arrange a vehicle and people.
 */
export const CLAIM_HOLD_MINUTES: Record<ListingKind, number> = {
  sale: 15,
  donation: 60,
};

export function claimExpiresAt(kind: ListingKind, from: Date = new Date()): string {
  return new Date(from.getTime() + CLAIM_HOLD_MINUTES[kind] * 60_000).toISOString();
}
