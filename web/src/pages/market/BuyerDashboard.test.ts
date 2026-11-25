import { describe, expect, it } from 'vitest';
import type { Claim, NearbyListing } from '../../services/api/market';
import { buyerImpact, dealStrips } from './BuyerDashboard';

const NOW = Date.parse('2026-11-25T12:00:00.000Z');
const inMin = (m: number) => new Date(NOW + m * 60_000).toISOString();

const claim = (over: Partial<Claim>): Claim =>
  ({ id: 'c', listingId: 'l', listingTitle: 'Thali', kind: 'sale', claimantId: 'b', claimantName: 'B', ownerId: 'o', ownerName: 'O', quantity: 2, total: 100, status: 'collected', pickupCode: '1234', area: 'A', address: 'A', location: { lat: 0, lng: 0 }, pickupUntil: inMin(60), createdAt: inMin(-60), ...over }) as Claim;

const listing = (over: Partial<NearbyListing>): NearbyListing =>
  ({ id: 'x', kind: 'sale', status: 'active', remainingQuantity: 3, price: 60, originalPrice: 100, pickupUntil: inMin(120), distanceKm: 2, photos: [], ...over }) as NearbyListing;

describe('buyer home', () => {
  it('"you saved" counts only collected orders, and never goes negative', () => {
    const impact = buyerImpact([
      claim({ total: 100, originalTotal: 250, quantity: 2 }),
      claim({ total: 50, originalTotal: 80, quantity: 1 }),
      claim({ status: 'reserved', total: 10, originalTotal: 999 }),
      claim({ status: 'cancelled', total: 10, originalTotal: 999 }),
      claim({ total: 40, quantity: 4 }), // no original price: saved nothing
      claim({ total: 90, originalTotal: 60, quantity: 1 }), // bad data: not a loss
    ]);
    expect(impact).toEqual({ saved: 150 + 30, servings: 8, orders: 4 });
  });

  it('deal strips: open sales only; ending soonest first; biggest discount first', () => {
    const items = [
      listing({ id: 'later', pickupUntil: inMin(300), price: 30, originalPrice: 100 }),
      listing({ id: 'soon', pickupUntil: inMin(30), price: 90, originalPrice: 100 }),
      listing({ id: 'donation', kind: 'donation', price: 0, pickupUntil: inMin(10) }),
      listing({ id: 'gone', pickupUntil: inMin(-5) }),
      listing({ id: 'sold-out', remainingQuantity: 0, pickupUntil: inMin(5) }),
      listing({ id: 'reserved', status: 'reserved', pickupUntil: inMin(5) }),
      listing({ id: 'no-discount', originalPrice: undefined, pickupUntil: inMin(60) }),
    ];
    const { endingSoon, bestDeals } = dealStrips(items, 'sale', NOW);
    expect(endingSoon.map((l) => l.id)).toEqual(['soon', 'no-discount', 'later']);
    expect(bestDeals.map((l) => l.id)).toEqual(['later', 'soon']);
    // NGOs: the donations strip holds only open donations.
    expect(dealStrips(items, 'donation', NOW).endingSoon.map((l) => l.id)).toEqual(['donation']);
  });
});
