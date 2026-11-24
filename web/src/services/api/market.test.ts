import { describe, expect, it } from 'vitest';
import { ENV } from '../../config/env';
import { fromServerClaim, fromServerListing } from './market';

describe('server shapes become screen shapes', () => {
  it('a listing: our photo paths get the server address; older records get safe defaults', () => {
    const l = fromServerListing({
      id: 'l1', ownerId: 'o', ownerName: 'Sharma Dhaba', ownerType: 'business', kind: 'sale', title: 'Rice', quantity: 10, remainingQuantity: 4,
      price: 60, originalPrice: 150, location: { lat: 1, lng: 2 }, area: 'Sector 15', availableUntil: '2026-11-24T20:00:00.000Z',
      status: 'active', createdAt: '2026-11-24T10:00:00.000Z', photos: ['/v1/media/photos/abc.jpg'], distanceKm: 2.5,
    });
    expect(l.photos).toEqual([`${ENV.API_URL}/v1/media/photos/abc.jpg`]);
    expect(l.allergens).toEqual([]);
    expect(l.pickupUntil).toBe('2026-11-24T20:00:00.000Z');
    expect(l.distanceKm).toBe(2.5);
  });

  it('a claim: accepted shows as reserved, the private address and code come through', () => {
    const c = fromServerClaim({
      id: 'c1', listingId: 'l1', listingTitle: 'Rice', listingKind: 'donation', claimantId: 'n', claimantName: 'Roti Bank', ownerId: 'o',
      ownerName: 'Sharma Dhaba', area: 'Sector 15', quantity: 2, total: 0, status: 'accepted', availableUntil: '2026-11-24T20:00:00.000Z',
      pickupAddress: 'Shop 4', pickupLocation: { lat: 1, lng: 2 }, pickupCode: '0427', createdAt: '2026-11-24T10:00:00.000Z',
    });
    expect(c.status).toBe('reserved');
    expect(c.address).toBe('Shop 4');
    expect(c.pickupCode).toBe('0427');
    expect(fromServerClaim({ status: 'rejected' } as unknown as Parameters<typeof fromServerClaim>[0]).status).toBe('cancelled');
  });
});
