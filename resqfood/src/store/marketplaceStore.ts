import { create } from 'zustand';
import { marketplaceApi, type NewListing } from '../services/api/marketplaceApi';
import { DEMO_USER_LOCATION } from '../services/mock/mockMarketplace';
import { distanceKm } from '../utils/geo';
import { windowClosed } from '../utils/dates';
import type { Claim, ClaimStatus, Coordinates, Listing, NearbyListing, User } from '../types';

type MarketplaceState = {
  listings: Listing[];
  claims: Claim[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  loadedFor: string | null;
  /** Where the viewer is. Comes from the device once location is wired up. */
  location: Coordinates;
  /** Who the listings were loaded for: a business gets its own, others nearby. */
  viewer: User | null;

  load: (user: User, opts?: { refresh?: boolean }) => Promise<void>;
  create: (owner: User, input: NewListing) => Promise<Listing | null>;
  removeListing: (ownerId: string, id: string) => Promise<boolean>;
  claim: (user: User, listingId: string, quantity: number) => Promise<Claim | null>;
  setClaimStatus: (userId: string, claimId: string, status: ClaimStatus) => Promise<boolean>;
  clearError: () => void;
  reset: () => void;
};

export const useMarketplaceStore = create<MarketplaceState>((set, get) => ({
  listings: [],
  claims: [],
  loading: false,
  refreshing: false,
  error: null,
  loadedFor: null,
  location: DEMO_USER_LOCATION,
  viewer: null,

  async load(user, opts) {
    const userId = user.id;
    const refresh = opts?.refresh ?? false;
    set(refresh ? { refreshing: true, error: null } : { loading: true, error: null });
    try {
      const [listings, claims] = await Promise.all([
        marketplaceApi.list(user, get().location),
        marketplaceApi.claims(userId),
      ]);
      set({ listings, claims, loading: false, refreshing: false, loadedFor: userId, viewer: user });
    } catch (err) {
      set({
        loading: false,
        refreshing: false,
        error: (err as Error).message ?? 'Could not load listings. Pull down to try again.',
      });
    }
  },

  async create(owner, input) {
    try {
      const listing = await marketplaceApi.create(owner, input);
      set({ listings: [listing, ...get().listings] });
      return listing;
    } catch (err) {
      set({ error: (err as Error).message });
      return null;
    }
  },

  async removeListing(ownerId, id) {
    const previous = get().listings;
    set({ listings: previous.filter((l) => l.id !== id) });
    try {
      await marketplaceApi.remove(ownerId, id);
      return true;
    } catch (err) {
      set({ listings: previous, error: (err as Error).message });
      return false;
    }
  },

  async claim(user, listingId, quantity) {
    try {
      const claim = await marketplaceApi.claim(user, listingId, quantity);
      // The listing changed server-side too (quantity, possibly status), so
      // take the fresh copy rather than guessing at it here.
      const listings = await marketplaceApi.list(user, get().location);
      set({ claims: [claim, ...get().claims], listings, error: null });
      return claim;
    } catch (err) {
      set({ error: (err as Error).message });
      return null;
    }
  },

  async setClaimStatus(userId, claimId, status) {
    const previous = get().claims;
    set({ claims: previous.map((c) => (c.id === claimId ? { ...c, status } : c)) });
    try {
      const updated = await marketplaceApi.updateClaim(userId, claimId, status);
      const viewer = get().viewer;
      const listings = viewer ? await marketplaceApi.list(viewer, get().location) : get().listings;
      set({ claims: get().claims.map((c) => (c.id === claimId ? updated : c)), listings });
      return true;
    } catch (err) {
      set({ claims: previous, error: (err as Error).message });
      return false;
    }
  },

  clearError: () => set({ error: null }),
  reset: () => set({ listings: [], claims: [], loadedFor: null, viewer: null, error: null }),
}));

/* ---------------------------- Selectors ---------------------------- */
/* Pure functions over the data, kept out of the components so the same     */
/* rule is not written slightly differently on three screens.               */

/** Adds each listing's distance from the viewer and sorts nearest first. */
export function nearby(
  listings: Listing[],
  from: Coordinates,
  radiusKm: number
): NearbyListing[] {
  return listings
    .map((listing) => ({ ...listing, distanceKm: distanceKm(from, listing.location) }))
    .filter((listing) => listing.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/** Still collectable: active, in date, and with something left. */
export function isAvailable(listing: Listing): boolean {
  return listing.status === 'active' && listing.remainingQuantity > 0 && !windowClosed(listing.availableUntil);
}

export function savingPercent(listing: Listing): number | null {
  if (listing.kind !== 'sale' || !listing.originalPrice || listing.originalPrice <= listing.price) {
    return null;
  }
  return Math.round(((listing.originalPrice - listing.price) / listing.originalPrice) * 100);
}

/** Requests this account made. */
export function myRequests(claims: Claim[], userId: string): Claim[] {
  return claims
    .filter((c) => c.claimantId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Requests made against this account's own listings. */
export function incomingRequests(claims: Claim[], userId: string): Claim[] {
  return claims
    .filter((c) => c.ownerId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Anything still waiting on this account to act. */
export function needsAction(claims: Claim[], userId: string): Claim[] {
  return claims.filter(
    (c) =>
      (c.ownerId === userId && c.status === 'pending') ||
      (c.claimantId === userId && c.status === 'accepted')
  );
}

/**
 * What this account has rescued through the marketplace.
 *
 * Only collected claims count. A request that was made but never picked up
 * saved nothing, and counting it would be the sort of invented achievement
 * this app refuses to show.
 */
export function marketplaceImpact(claims: Claim[], userId: string) {
  const collected = claims.filter((c) => c.status === 'collected');
  const received = collected.filter((c) => c.claimantId === userId);
  const given = collected.filter((c) => c.ownerId === userId);

  return {
    received: received.length,
    given: given.length,
    portions: [...received, ...given].reduce((sum, c) => sum + c.quantity, 0),
    spent: received.reduce((sum, c) => sum + c.total, 0),
  };
}
