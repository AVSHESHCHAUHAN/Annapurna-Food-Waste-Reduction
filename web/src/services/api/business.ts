import { ENV } from '../../config/env';
import { BUSINESS_FEATURES, CUISINES, PAYMENT_OPTIONS, WEEKDAYS, type BusinessFeature, type BusinessType, type Cuisine, type Hours, type PaymentOption } from '../../lib/business';
import { haversineKm, type LatLng, type Radius } from '../../utils/geo';
import { currentSession, requireToken } from './currentSession';
import { DEMO_MARKET_STORE } from './demoMarket';
import { demoStore } from './demoStore';
import { request } from './http';
import { fromServerListing, type Claim, type Listing, type NearbyListing, type ServerListing } from './market';
import type { PublicReview, Rating } from '../../lib/quality';
import { AuthError } from './types';

/** Everything a business tells us (its own view; admins see the same). */
export type BusinessProfile = {
  name: string;
  type: BusinessType;
  cuisines: Cuisine[];
  address: string;
  landmark?: string;
  area: string;
  city: string;
  state: string;
  pin: string;
  location: LatLng;
  hours: Hours;
  holidays?: string;
  phone: string;
  whatsapp?: string;
  gstin?: string;
  features: BusinessFeature[];
  payments: PaymentOption[];
  zomatoUrl?: string;
  swiggyUrl?: string;
};

/** What anyone signed in may see: never the street address, phone, WhatsApp or GSTIN. */
export type PublicBusiness = Pick<
  BusinessProfile,
  'name' | 'type' | 'cuisines' | 'area' | 'city' | 'hours' | 'holidays' | 'features' | 'payments' | 'zomatoUrl' | 'swiggyUrl' | 'location'
> & { id: string; verified: boolean; distanceKm?: number };

export type BusinessPage = PublicBusiness & { listings: NearbyListing[]; rating: Rating; reviews: PublicReview[] };

export type BusinessApi = {
  /** This business's own profile, or null before it has one. */
  own(): Promise<BusinessProfile | null>;
  save(profile: BusinessProfile): Promise<BusinessProfile>;
  search(center: LatLng, radiusKm: Radius, query: string): Promise<PublicBusiness[]>;
  page(id: string, center: LatLng): Promise<BusinessPage>;
};

/** The server takes lists as named yes/no flags. */
const flags = (keys: readonly string[], chosen: readonly string[]) => Object.fromEntries(keys.map((k) => [k, chosen.includes(k)]));
export const toServerProfile = (p: BusinessProfile) => ({
  ...p,
  landmark: p.landmark ?? '',
  holidays: p.holidays ?? '',
  whatsapp: p.whatsapp ?? '',
  gstin: p.gstin ?? '',
  zomatoUrl: p.zomatoUrl ?? '',
  swiggyUrl: p.swiggyUrl ?? '',
  cuisines: flags(CUISINES, p.cuisines),
  features: flags(BUSINESS_FEATURES, p.features),
  payments: flags(PAYMENT_OPTIONS, p.payments),
});

const auth = async () => ({ token: await requireToken() });

const realBusiness: BusinessApi = {
  async own() {
    try {
      return await request<BusinessProfile>('/v1/business/profile', {
        method: 'GET',
        ...(await auth()),
      });
    } catch (err) {
      if (err instanceof AuthError && err.serverCode === 'no_profile') return null;
      throw err;
    }
  },
  save: async (profile) =>
    request<BusinessProfile>('/v1/business/profile', {
      method: 'PUT',
      body: toServerProfile(profile),
      ...(await auth()),
    }),
  search: async (center, radiusKm, query) => {
    const qs = new URLSearchParams({
      lat: String(center.lat),
      lng: String(center.lng),
      radiusKm: String(radiusKm),
      q: query.trim().slice(0, 60),
    });
    return (
      await request<{ items: PublicBusiness[] }>(`/v1/businesses?${qs}`, {
        method: 'GET',
        ...(await auth()),
      })
    ).items;
  },
  page: async (id, center) => {
    const qs = new URLSearchParams({
      lat: String(center.lat),
      lng: String(center.lng),
    });
    const body = await request<PublicBusiness & { listings: ServerListing[]; rating: Rating; reviews: PublicReview[] }>(`/v1/businesses/${encodeURIComponent(id)}?${qs}`, { method: 'GET', ...(await auth()) });
    return {
      ...body,
      listings: body.listings.map((l) => ({
        ...fromServerListing(l),
        distanceKm: haversineKm(center, l.location),
      })),
    };
  },
};

/**
 * Test mode: the businesses behind the test listings get a profile made up
 * from their name; your own profile stays in this tab. Nothing is sent.
 */
const DEMO_PROFILE = 'annapurna.demo.businessProfile';
const typeFromName = (name: string): BusinessType =>
  /hotel/i.test(name)
    ? 'hotel'
    : /caterer/i.test(name)
      ? 'caterer'
      : /bake/i.test(name)
        ? 'bakery'
        : /hostel/i.test(name)
          ? 'hostel_mess'
          : /caf/i.test(name)
            ? 'cafe'
            : 'restaurant';
const allDay = { closed: false as const, open: '09:00', close: '23:00' };
const DEMO_HOURS: Hours = Object.fromEntries(WEEKDAYS.map((d) => [d, allDay])) as Hours;

export function createDemoBusiness(me = () => currentSession.session?.user): BusinessApi {
  const listings = () => (demoStore.load<{ listings: [string, Listing][] }>(DEMO_MARKET_STORE)?.listings ?? []).map(([, l]) => l);
  const saved = () => demoStore.load<BusinessProfile>(DEMO_PROFILE);
  const publicOf = (ownerId: string, center: LatLng): PublicBusiness | null => {
    const mine = me()?.id === ownerId ? saved() : null;
    const theirs = listings().filter((l) => l.ownerId === ownerId);
    const first = theirs[0];
    if (!mine && !first) return null;
    const name = mine?.name ?? first?.ownerName ?? '';
    const location = mine?.location ?? (first as Listing).location;
    return {
      id: ownerId,
      name,
      type: mine?.type ?? typeFromName(name),
      cuisines: mine?.cuisines ?? ['north_indian'],
      area: mine?.area ?? first?.area ?? '',
      city: mine?.city ?? 'Faridabad',
      hours: mine?.hours ?? DEMO_HOURS,
      features: mine?.features ?? [],
      payments: mine?.payments ?? ['upi', 'cash'],
      location,
      verified: true,
      distanceKm: haversineKm(center, location),
    };
  };
  return {
    async own() {
      return saved();
    },
    async save(profile) {
      demoStore.save(DEMO_PROFILE, profile);
      return profile;
    },
    async search(center, radiusKm, query) {
      const q = query.trim().toLowerCase();
      const owners = [...new Set([...listings().map((l) => l.ownerId), ...(saved() && me() ? [me()!.id] : [])])];
      return owners
        .map((id) => publicOf(id, center))
        .filter((b): b is PublicBusiness => !!b && (b.distanceKm ?? 0) <= radiusKm)
        .filter((b) => !q || [b.name, b.area, b.city].some((x) => x.toLowerCase().includes(q)))
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    },
    async page(id, center) {
      const b = publicOf(id, center);
      if (!b) throw new AuthError('invalid', undefined, 'not_found');
      const now = new Date().toISOString();
      const live = listings().filter((l) => l.ownerId === id && l.status === 'active' && l.availableUntil > now && l.remainingQuantity > 0);
      // The exact address is private until someone reserves: never on a business page.
      const strip = ({ address: _address, ...rest }: Listing & { address?: string }): Listing => rest;
      return {
        ...b,
        ...demoStanding(id),
        listings: live.map((l) => ({
          ...strip(l),
          distanceKm: haversineKm(center, l.location),
        })),
      };
    },
  };
}

/** Test mode: the same rating as the server would give, from this tab's rated pickups. */
export function demoStanding(ownerId: string): { rating: Rating; reviews: PublicReview[] } {
  const rated = (demoStore.load<{ claims: [string, Claim][] }>(DEMO_MARKET_STORE)?.claims ?? [])
    .map(([, c]) => c)
    .filter((c) => c.ownerId === ownerId && c.review)
    .sort((a, b) => (b.review as NonNullable<Claim['review']>).at.localeCompare((a.review as NonNullable<Claim['review']>).at));
  const stars = rated.map((c) => (c.review as NonNullable<Claim['review']>).stars);
  return {
    rating: stars.length ? { average: Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10, count: stars.length } : { average: 0, count: 0 },
    reviews: rated.slice(0, 5).map((c) => {
      const r = c.review as NonNullable<Claim['review']>;
      return { stars: r.stars, ...(r.comment ? { comment: r.comment } : {}), at: r.at, by: c.claimantName.trim().split(/\s+/)[0] ?? '' };
    }),
  };
}

/** Rule 2: screens call this, never fetch. */
export const businessApi: BusinessApi = ENV.DEMO_MODE ? createDemoBusiness() : realBusiness;
