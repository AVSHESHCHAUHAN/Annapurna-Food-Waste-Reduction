import { ENV } from '../../config/env';
import { request } from './client';
import { mockMarketplace } from '../mock/mockMarketplace';
import { mediaApi } from './mediaApi';
import { RADIUS_OPTIONS } from '../../utils/geo';
import type { Claim, ClaimStatus, Coordinates, Listing, User } from '../../types';

export type NewListing = Omit<
  Listing,
  'id' | 'ownerId' | 'ownerName' | 'ownerType' | 'status' | 'createdAt' | 'remainingQuantity'
>;

/** Fetched once at the widest radius the app offers; narrowing it is a
 *  filter on the device, so switching 3 / 5 / 11 / 25 km needs no request. */
const FETCH_RADIUS_KM = Math.max(...RADIUS_OPTIONS);

/** Ordering goes live in the next milestone. Until then the live app says
 *  so plainly instead of failing with a confusing "not found". */
const ORDERING_NOT_LIVE = 'Ordering is not available yet. It is coming in the next update.';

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
  /**
   * What this viewer works with: listings near them, plus — for a business —
   * its own at any distance and in any status. Demo mode returns the whole
   * local set and the screens filter it.
   */
  list(viewer: User, location: Coordinates): Promise<Listing[]> {
    if (ENV.DEMO_MODE) return mockMarketplace.list();
    const nearby = request<Listing[]>(
      `/listings?lat=${location.lat}&lng=${location.lng}&radiusKm=${FETCH_RADIUS_KM}`
    );
    if (viewer.accountType !== 'business') return nearby;
    // A business also sees what others nearby are offering (its "Nearby"
    // tab), so it gets both; its own come first and win on duplicates.
    return Promise.all([request<Listing[]>('/listings/mine'), nearby]).then(([mine, near]) => {
      const own = new Set(mine.map((l) => l.id));
      return [...mine, ...near.filter((l) => !own.has(l.id))];
    });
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
    if (ORDERING_NOT_LIVE) return Promise.reject(new Error(ORDERING_NOT_LIVE));
    return request<Claim>('/claims', { method: 'POST', body: { listingId, quantity } });
  },

  updateClaim(userId: string, claimId: string, status: ClaimStatus): Promise<Claim> {
    if (ENV.DEMO_MODE) return mockMarketplace.updateClaim(userId, claimId, status);
    if (ORDERING_NOT_LIVE) return Promise.reject(new Error(ORDERING_NOT_LIVE));
    return request<Claim>(`/claims/${claimId}`, { method: 'PATCH', body: { status } });
  },
};
