import { ENV } from '../../config/env';
import type { LatLng, Radius } from '../../utils/geo';
import { requireToken } from './currentSession';
import { createDemoMarket } from './demoMarket';
import { request } from './http';
import type { AccountType } from './types';

export type ListingKind = 'donation' | 'sale';
export type FoodType = 'veg' | 'egg' | 'nonveg';
export type Allergen = 'nuts' | 'dairy' | 'gluten' | 'soy' | 'seafood';
export type Temperature = 'hot' | 'chilled' | 'room';
export type ListingStatus = 'active' | 'reserved' | 'collected' | 'expired' | 'cancelled';

export type Listing = {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerType: AccountType;
  ownerVerified: boolean;
  kind: ListingKind;
  title: string;
  description?: string;
  foodType: FoodType;
  allergens: Allergen[];
  temperature: Temperature;
  /** Packed by the business, or the receiver brings containers. */
  packed: boolean;
  /** Servings listed; never changes. */
  quantity: number;
  /** Servings still bookable. */
  remainingQuantity: number;
  /** Rupees; 0 for a donation. */
  price: number;
  originalPrice?: number;
  cookedAt: string;
  /** Safe to eat until — freshness is computed from this on read (rule 3). */
  availableUntil: string;
  pickupUntil: string;
  area: string;
  location: LatLng;
  photos: string[];
  status: ListingStatus;
  createdAt: string;
};

export type NearbyListing = Listing & { distanceKm: number };

export type ClaimStatus = 'reserved' | 'collected' | 'cancelled';

export type Claim = {
  id: string;
  listingId: string;
  listingTitle: string;
  kind: ListingKind;
  photo?: string;
  claimantId: string;
  claimantName: string;
  ownerId: string;
  ownerName: string;
  quantity: number;
  /** Rupees the claimant pays at pickup; 0 for a donation. */
  total: number;
  status: ClaimStatus;
  /** Shown to the claimant; the business types it at handover. */
  pickupCode: string;
  area: string;
  /** Revealed only once claimed. */
  address: string;
  location: LatLng;
  pickupUntil: string;
  createdAt: string;
  collectedAt?: string;
  /** Test mode only: lets a business practise confirming a pickup. */
  demoCode?: string;
};

export type NewListing = Omit<
  Listing,
  'id' | 'ownerId' | 'ownerName' | 'ownerType' | 'ownerVerified' | 'remainingQuantity' | 'status' | 'createdAt'
> & { address: string };

export type MarketApi = {
  nearby(center: LatLng, radiusKm: Radius): Promise<NearbyListing[]>;
  listing(id: string, center: LatLng): Promise<NearbyListing>;
  mine(): Promise<Listing[]>;
  create(input: NewListing): Promise<Listing>;
  cancelListing(id: string): Promise<Listing>;
  claim(listingId: string, quantity: number): Promise<Claim>;
  myClaims(): Promise<Claim[]>;
  /** Business: claims on its own listings. */
  incoming(): Promise<Claim[]>;
  confirmPickup(claimId: string, code: string): Promise<Claim>;
  cancelClaim(claimId: string): Promise<Claim>;
};

const auth = async () => ({ token: await requireToken() });

/**
 * The server routes these will call (phase 2-4). They are not live yet, so
 * production keeps the marketplace switched off (`MARKET_ENABLED`) rather
 * than show buttons that fail — a button that shows fake data is worse than
 * no button.
 */
export const realMarket: MarketApi = {
  nearby: async (c, r) =>
    (await request<{ items: NearbyListing[] }>(`/v1/listings?lat=${c.lat}&lng=${c.lng}&radiusKm=${r}`, { method: 'GET', ...(await auth()) })).items,
  listing: async (id, c) => request(`/v1/listings/${encodeURIComponent(id)}?lat=${c.lat}&lng=${c.lng}`, { method: 'GET', ...(await auth()) }),
  mine: async () => (await request<{ items: Listing[] }>('/v1/listings/mine', { method: 'GET', ...(await auth()) })).items,
  create: async (input) => request('/v1/listings', { body: input, ...(await auth()) }),
  cancelListing: async (id) => request(`/v1/listings/${encodeURIComponent(id)}/cancel`, { ...(await auth()) }),
  claim: async (listingId, quantity) => request('/v1/claims', { body: { listingId, quantity }, ...(await auth()) }),
  myClaims: async () => (await request<{ items: Claim[] }>('/v1/claims/mine', { method: 'GET', ...(await auth()) })).items,
  incoming: async () => (await request<{ items: Claim[] }>('/v1/claims/incoming', { method: 'GET', ...(await auth()) })).items,
  confirmPickup: async (id, code) => request(`/v1/claims/${encodeURIComponent(id)}/collect`, { body: { code }, ...(await auth()) }),
  cancelClaim: async (id) => request(`/v1/claims/${encodeURIComponent(id)}/cancel`, { ...(await auth()) }),
};

/** Off in production until the listing and claim routes are live. */
export const MARKET_ENABLED = ENV.DEMO_MODE;

/** Rule 2: screens call this, never fetch. */
export const marketApi: MarketApi = ENV.DEMO_MODE ? createDemoMarket() : realMarket;
