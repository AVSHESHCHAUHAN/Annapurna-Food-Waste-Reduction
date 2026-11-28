import { ENV } from '../../config/env';
import type { LatLng, Radius } from '../../utils/geo';
import { requireToken } from './currentSession';
import { createDemoMarket } from './demoMarket';
import { request } from './http';
import type { AccountType } from './types';
import type { FoodTag, Offer } from '../../lib/food';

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
  /** How it is made, as the business declares it. */
  tags?: FoodTag[];
  /** Sales only: 1+1, or a combo (what is in it: offerNote). The price is per deal. */
  offer?: Offer;
  offerNote?: string;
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
  /** At the listing's original price, for sales that had one: "you saved" is the difference. */
  originalTotal?: number;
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

/** The server's shapes (server/src/types/index.ts). */
export type ServerListing = Omit<Listing, 'ownerVerified' | 'foodType' | 'allergens' | 'temperature' | 'packed' | 'cookedAt' | 'pickupUntil' | 'photos' | 'status'> & {
  status: ListingStatus;
  foodType?: FoodType;
  allergens?: Allergen[];
  temperature?: Temperature;
  packed?: boolean;
  cookedAt?: string;
  pickupUntil?: string;
  photos?: string[];
  imageUrl?: string;
  distanceKm?: number;
};
type ServerClaim = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingKind: ListingKind;
  claimantId: string;
  claimantName: string;
  ownerId: string;
  ownerName: string;
  area: string;
  quantity: number;
  total: number;
  originalTotal?: number;
  status: 'pending' | 'accepted' | 'collected' | 'cancelled' | 'rejected';
  availableUntil: string;
  pickupUntil?: string;
  pickupAddress?: string;
  pickupLocation?: LatLng;
  pickupCode?: string;
  photo?: string;
  createdAt: string;
  collectedAt?: string;
};

/** Our photos come back as paths on the server ("/v1/media/photos/…"). */
const photoUrl = (p: string) => (p.startsWith('/') ? `${ENV.API_URL}${p}` : p);

export function fromServerListing(l: ServerListing): NearbyListing {
  return {
    ...l,
    // Only verified businesses can post (server permission table).
    ownerVerified: true,
    foodType: l.foodType ?? 'veg',
    allergens: l.allergens ?? [],
    temperature: l.temperature ?? 'room',
    packed: l.packed ?? true,
    cookedAt: l.cookedAt ?? l.createdAt,
    pickupUntil: l.pickupUntil ?? l.availableUntil,
    photos: (l.photos ?? (l.imageUrl ? [l.imageUrl] : [])).map(photoUrl),
    distanceKm: l.distanceKm ?? 0,
  };
}

export function fromServerClaim(c: ServerClaim): Claim {
  return {
    id: c.id,
    listingId: c.listingId,
    listingTitle: c.listingTitle,
    kind: c.listingKind,
    photo: c.photo ? photoUrl(c.photo) : undefined,
    claimantId: c.claimantId,
    claimantName: c.claimantName,
    ownerId: c.ownerId,
    ownerName: c.ownerName,
    quantity: c.quantity,
    total: c.total,
    originalTotal: c.originalTotal,
    status: c.status === 'collected' ? 'collected' : c.status === 'cancelled' || c.status === 'rejected' ? 'cancelled' : 'reserved',
    pickupCode: c.pickupCode ?? '',
    area: c.area,
    address: c.pickupAddress ?? c.area,
    location: c.pickupLocation ?? { lat: 0, lng: 0 },
    pickupUntil: c.pickupUntil ?? c.availableUntil,
    createdAt: c.createdAt,
    collectedAt: c.collectedAt,
  };
}

export const realMarket: MarketApi = {
  nearby: async (c, r) =>
    (await request<{ items: ServerListing[] }>(`/v1/listings?lat=${c.lat}&lng=${c.lng}&radiusKm=${r}`, { method: 'GET', ...(await auth()) })).items.map(
      fromServerListing
    ),
  listing: async (id, c) =>
    fromServerListing(await request<ServerListing>(`/v1/listings/${encodeURIComponent(id)}?lat=${c.lat}&lng=${c.lng}`, { method: 'GET', ...(await auth()) })),
  mine: async () => (await request<{ items: ServerListing[] }>('/v1/listings/mine', { method: 'GET', ...(await auth()) })).items.map(fromServerListing),
  create: async (input) => {
    const { token } = await auth();
    // Rule 11: photos are uploaded first; the listing stores their URLs.
    const photos: string[] = [];
    for (const p of input.photos) {
      photos.push(p.startsWith('data:') ? (await request<{ url: string }>('/v1/media/photo', { body: { image: p }, token })).url : p);
    }
    return fromServerListing(await request<ServerListing>('/v1/listings', { body: { ...input, photos }, token }));
  },
  cancelListing: async (id) => fromServerListing(await request<ServerListing>(`/v1/listings/${encodeURIComponent(id)}/cancel`, { ...(await auth()) })),
  claim: async (listingId, quantity) => fromServerClaim(await request<ServerClaim>('/v1/claims', { body: { listingId, quantity }, ...(await auth()) })),
  myClaims: async () => (await request<{ items: ServerClaim[] }>('/v1/claims/mine', { method: 'GET', ...(await auth()) })).items.map(fromServerClaim),
  incoming: async () => (await request<{ items: ServerClaim[] }>('/v1/claims/incoming', { method: 'GET', ...(await auth()) })).items.map(fromServerClaim),
  confirmPickup: async (id, code) =>
    fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}/collect`, { body: { code }, ...(await auth()) })),
  cancelClaim: async (id) => fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}/cancel`, { ...(await auth()) })),
};

/** On everywhere: test data in previews, the real server in production. */
export const MARKET_ENABLED = true;

/** Rule 2: screens call this, never fetch. */
export const marketApi: MarketApi = ENV.DEMO_MODE ? createDemoMarket() : realMarket;
