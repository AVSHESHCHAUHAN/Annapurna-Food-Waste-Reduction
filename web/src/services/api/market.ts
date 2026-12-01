import { ENV } from '../../config/env';
import type { LatLng, Radius } from '../../utils/geo';
import { requireToken } from './currentSession';
import { createDemoMarket } from './demoMarket';
import { request } from './http';
import type { AccountType } from './types';
import type { FoodTag, Offer } from '../../lib/food';
import type { Rating, RefusalReason } from '../../lib/quality';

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
  /** The business's rating (listing detail only; households are not rated). */
  ownerRating?: Rating;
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
  /** Missing = cooked food. Packaged food and groceries come from homes (or businesses), never home-cooked. */
  itemKind?: 'cooked' | 'packaged' | 'grocery';
  /** Packaged food and groceries: the date printed on the pack (YYYY-MM-DD). */
  bestBefore?: string;
  weightKg?: number;
  /** One of PORTION_UNITS (lib/units.ts); older listings say 'servings' or 'items'. */
  unit?: string;
  /** Weight and volume units: the size of one portion (500 → "500 g"). */
  portionSize?: number;
  status: ListingStatus;
  createdAt: string;
};

export type NearbyListing = Listing & { distanceKm: number };

export type ClaimStatus = 'reserved' | 'collected' | 'cancelled' | 'refused';

export type Claim = {
  id: string;
  listingId: string;
  listingTitle: string;
  kind: ListingKind;
  /** 'items' for packaged food and groceries; 'servings' for older cooked food; else a PORTION_UNIT. */
  unit?: string;
  portionSize?: number;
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
  /** Last change (for a cancelled pickup: when it was cancelled). */
  updatedAt?: string;
  collectedAt?: string;
  refusedAt?: string;
  /** Refused at pickup by the claimant, with why. */
  refusal?: { reason: RefusalReason; note?: string };
  /** The claimant's rating after collecting (once). */
  review?: { stars: number; comment?: string; at: string };
  /** Test mode only: lets a business practise confirming a pickup. */
  demoCode?: string;
};

export type NewListing = Omit<
  Listing,
  'id' | 'ownerId' | 'ownerName' | 'ownerType' | 'ownerVerified' | 'ownerRating' | 'remainingQuantity' | 'status' | 'createdAt'
> & { address: string };

export type MarketApi = {
  nearby(center: LatLng, radiusKm: Radius): Promise<NearbyListing[]>;
  listing(id: string, center: LatLng): Promise<NearbyListing>;
  mine(): Promise<Listing[]>;
  create(input: NewListing): Promise<Listing>;
  /** A household gives sealed packaged food or dry groceries to NGOs (free, never home-cooked). */
  donateFromHome(input: HomeDonation): Promise<Listing>;
  cancelListing(id: string): Promise<Listing>;
  claim(listingId: string, quantity: number): Promise<Claim>;
  myClaims(): Promise<Claim[]>;
  /** One pickup, either side (the business never gets the code). */
  claimById(claimId: string): Promise<Claim>;
  /** Business: claims on its own listings. */
  incoming(): Promise<Claim[]>;
  confirmPickup(claimId: string, code: string): Promise<Claim>;
  cancelClaim(claimId: string): Promise<Claim>;
  /** The claimant refuses the food at the counter. A safety reason takes the listing down. */
  refuseClaim(claimId: string, reason: RefusalReason, note?: string): Promise<Claim>;
  /** The claimant rates a collected pickup, once. */
  reviewClaim(claimId: string, stars: number, comment?: string): Promise<Claim>;
};

export type HomeDonation = {
  itemKind: 'packaged' | 'grocery';
  title: string;
  description?: string;
  foodType: FoodType;
  quantity: number;
  weightKg: number;
  bestBefore: string;
  pickupUntil: string;
  sealed: boolean;
  area: string;
  address: string;
  location: LatLng;
  /** Data URIs from the camera; uploaded first (rule 11). */
  photos: string[];
};

const auth = async () => ({ token: await requireToken() });

/** Rule 11: photos are uploaded first; a listing stores their URLs. */
async function uploadPhotos(photos: string[], token: string): Promise<string[]> {
  const urls: string[] = [];
  for (const p of photos) urls.push(p.startsWith('data:') ? (await request<{ url: string }>('/v1/media/photo', { body: { image: p }, token })).url : p);
  return urls;
}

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
  unit?: string;
  portionSize?: number;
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
  status: 'pending' | 'accepted' | 'collected' | 'cancelled' | 'rejected' | 'refused';
  availableUntil: string;
  refusal?: Claim['refusal'];
  review?: Claim['review'];
  updatedAt?: string;
  refusedAt?: string;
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
    // Businesses can post only once verified (server permission table); households have nothing to verify.
    ownerVerified: l.ownerType === 'business',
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
    ...(c.unit ? { unit: c.unit } : {}),
    ...(c.portionSize ? { portionSize: c.portionSize } : {}),
    photo: c.photo ? photoUrl(c.photo) : undefined,
    claimantId: c.claimantId,
    claimantName: c.claimantName,
    ownerId: c.ownerId,
    ownerName: c.ownerName,
    quantity: c.quantity,
    total: c.total,
    originalTotal: c.originalTotal,
    status: c.status === 'collected' ? 'collected' : c.status === 'refused' ? 'refused' : c.status === 'cancelled' || c.status === 'rejected' ? 'cancelled' : 'reserved',
    ...(c.refusal ? { refusal: c.refusal } : {}),
    ...(c.updatedAt ? { updatedAt: c.updatedAt } : {}),
    ...(c.refusedAt ? { refusedAt: c.refusedAt } : {}),
    ...(c.review ? { review: c.review } : {}),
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
  donateFromHome: async (input) => {
    const { token } = await auth();
    const photos = await uploadPhotos(input.photos, token);
    return fromServerListing(await request<ServerListing>('/v1/listings/home', { body: { ...input, photos }, token }));
  },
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
  claimById: async (id) => fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}`, { method: 'GET', ...(await auth()) })),
  myClaims: async () => (await request<{ items: ServerClaim[] }>('/v1/claims/mine', { method: 'GET', ...(await auth()) })).items.map(fromServerClaim),
  incoming: async () => (await request<{ items: ServerClaim[] }>('/v1/claims/incoming', { method: 'GET', ...(await auth()) })).items.map(fromServerClaim),
  confirmPickup: async (id, code) =>
    fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}/collect`, { body: { code }, ...(await auth()) })),
  cancelClaim: async (id) => fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}/cancel`, { ...(await auth()) })),
  refuseClaim: async (id, reason, note) =>
    fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}/refuse`, { body: { reason, ...(note ? { note } : {}) }, ...(await auth()) })),
  reviewClaim: async (id, stars, comment) =>
    fromServerClaim(await request<ServerClaim>(`/v1/claims/${encodeURIComponent(id)}/review`, { body: { stars, ...(comment ? { comment } : {}) }, ...(await auth()) })),
};

/** On everywhere: test data in previews, the real server in production. */
export const MARKET_ENABLED = true;

/** Rule 2: screens call this, never fetch. */
export const marketApi: MarketApi = ENV.DEMO_MODE ? createDemoMarket() : realMarket;
