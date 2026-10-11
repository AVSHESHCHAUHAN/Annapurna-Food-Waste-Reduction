import { ENV } from '../../config/env';
import { request } from './client';
import { mockMarketplace } from '../mock/mockMarketplace';
import { mediaApi } from './mediaApi';
import type { Claim, ClaimStatus, Listing, User } from '../../types';

export type NewListing = Omit<
  Listing,
  'id' | 'ownerId' | 'ownerName' | 'ownerType' | 'status' | 'createdAt'
>;

/**
 * Marketplace API.
 *
 * Note what is NOT here: distance. The backend computes it per request from
 * the caller's coordinates using a 2dsphere index, and demo mode computes it
 * on the device with the same maths. Either way it belongs to the viewer,
 * not to the listing, so it is never part of what gets saved.
 *
 * The real endpoints take the caller's identity from the JWT and ignore the
 * `user` argument; it is passed explicitly in demo mode because there is no
 * server to infer it from.
 */
export const marketplaceApi = {
  list(): Promise<Listing[]> {
    if (ENV.DEMO_MODE) return mockMarketplace.list();
    // The real call sends the viewer's coordinates and radius as query
    // parameters: /listings?lat=..&lng=..&radiusKm=11
    return request<Listing[]>('/listings');
  },

  get(id: string): Promise<Listing> {
    if (ENV.DEMO_MODE) return mockMarketplace.get(id);
    return request<Listing>(`/listings/${id}`);
  },

  async create(owner: User, input: NewListing): Promise<Listing> {
    if (ENV.DEMO_MODE) return mockMarketplace.create(owner, input);
    // Same rule as inventory: the database stores a URL, never the image.
    const imageUrl = await mediaApi.toStorableUrl(input.imageUrl);
    return request<Listing>('/listings', { method: 'POST', body: { ...input, imageUrl } });
  },

  remove(ownerId: string, id: string): Promise<{ id: string }> {
    if (ENV.DEMO_MODE) return mockMarketplace.remove(ownerId, id);
    return request<{ id: string }>(`/listings/${id}`, { method: 'DELETE' });
  },

  claims(userId: string): Promise<Claim[]> {
    if (ENV.DEMO_MODE) return mockMarketplace.claims(userId);
    return request<Claim[]>('/claims');
  },

  claim(user: User, listingId: string, quantity: number): Promise<Claim> {
    if (ENV.DEMO_MODE) return mockMarketplace.claim(user, listingId, quantity);
    return request<Claim>('/claims', { method: 'POST', body: { listingId, quantity } });
  },

  updateClaim(userId: string, claimId: string, status: ClaimStatus): Promise<Claim> {
    if (ENV.DEMO_MODE) return mockMarketplace.updateClaim(userId, claimId, status);
    return request<Claim>(`/claims/${claimId}`, { method: 'PATCH', body: { status } });
  },
};
