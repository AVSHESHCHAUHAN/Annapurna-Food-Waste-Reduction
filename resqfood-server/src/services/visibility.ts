import type { Claim } from '../types/index.js';

/**
 * What each side of an order may see. The single place this is decided.
 *
 * Before the business accepts: names, area, quantity — nothing that lets
 * anyone contact or find the other person. Without this, anyone could spam
 * requests they never intend to collect and harvest the phone number of
 * every restaurant in the city.
 *
 * After acceptance (and once collected): both phone numbers and the exact
 * pickup point. The 4-digit pickup code goes to the claimant ONLY — the
 * business types in the code the claimant shows, so the business seeing it
 * would make "collected" meaningless.
 */
const REVEALED: Claim['status'][] = ['accepted', 'collected'];

export function visibleClaim(claim: Claim, viewerId: string): Claim {
  const { claimantPhone, ownerPhone, pickupLocation, pickupAddress, pickupCode, ...base } = claim;
  if (!REVEALED.includes(claim.status)) return base;
  const revealed: Claim = { ...base, claimantPhone, ownerPhone, pickupLocation, pickupAddress };
  if (viewerId === claim.claimantId && claim.status === 'accepted') revealed.pickupCode = pickupCode;
  // Strip keys that were never set, so the app sees absent rather than undefined.
  return Object.fromEntries(Object.entries(revealed).filter(([, v]) => v !== undefined)) as Claim;
}
