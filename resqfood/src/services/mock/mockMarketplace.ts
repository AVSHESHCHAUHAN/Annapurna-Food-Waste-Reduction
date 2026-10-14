import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Claim, ClaimStatus, Listing, User } from '../../types';
import { hoursFromNow, daysFromNow } from '../../utils/dates';
import { HttpError } from '../api/client';

/**
 * Demo-mode marketplace.
 *
 * The listings are placed at real areas around Faridabad so the distance
 * filter has something honest to do — a few are deliberately outside the
 * 11 km default, so changing the radius visibly changes the results rather
 * than just re-ordering the same cards.
 *
 * Collection windows are generated relative to now, so a listing is always
 * "closes in 3 hours" rather than a date that went stale months ago.
 */

const delay = (ms = 450) => new Promise((resolve) => setTimeout(resolve, ms));

/** Where the demo user is standing: Ballabgarh, Faridabad. */
export const DEMO_USER_LOCATION = { lat: 28.3396, lng: 77.3216 };

const AREAS = {
  ballabgarh: { area: 'Ballabgarh', lat: 28.3396, lng: 77.3216 },
  sector21c: { area: 'Sector 21C', lat: 28.3624, lng: 77.3178 },
  oldFaridabad: { area: 'Old Faridabad', lat: 28.3924, lng: 77.3184 },
  nit: { area: 'NIT Faridabad', lat: 28.3803, lng: 77.2986 },
  sector15: { area: 'Sector 15', lat: 28.4021, lng: 77.3089 },
  greenfield: { area: 'Greenfield Colony', lat: 28.4189, lng: 77.3062 },
  sector37: { area: 'Sector 37', lat: 28.4356, lng: 77.3011 },
  surajkund: { area: 'Surajkund', lat: 28.4698, lng: 77.2856 },
  sector81: { area: 'Sector 81', lat: 28.3072, lng: 77.3502 },
};

type SeedListing = Omit<Listing, 'id' | 'createdAt' | 'location' | 'area' | 'remainingQuantity'> & {
  place: keyof typeof AREAS;
};

const SEED: SeedListing[] = [
  {
    ownerId: 'b_tandoor',
    ownerName: 'Punjabi Tandoor',
    ownerType: 'business',
    title: 'Dal makhani and rice',
    description:
      'Made this morning, kept hot all day. Roughly eight portions left after the lunch rush.',
    category: 'grains',
    quantity: 8,
    unit: 'portions',
    kind: 'sale',
    price: 40,
    originalPrice: 160,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(4),
    status: 'active',
    place: 'ballabgarh',
  },
  // These two belong to the business demo account, so signing in as a
  // business lands on a populated "Your listings" rather than an empty page —
  // and anything a household reserves from them shows up as a real incoming
  // request when you switch accounts.
  {
    ownerId: 'u_business',
    ownerName: 'Sharma Restaurant',
    ownerType: 'business',
    title: 'Paneer butter masala with naan',
    description: 'Cooked for a booking that turned up smaller than expected. Never served.',
    category: 'other',
    quantity: 12,
    unit: 'portions',
    kind: 'sale',
    price: 60,
    originalPrice: 220,
    fulfilment: 'both',
    availableUntil: hoursFromNow(5),
    status: 'active',
    place: 'ballabgarh',
  },
  {
    ownerId: 'u_business',
    ownerName: 'Sharma Restaurant',
    ownerType: 'business',
    title: 'Veg biryani — party surplus',
    description: 'Sealed trays from an evening function. Enough for about thirty people.',
    category: 'grains',
    quantity: 30,
    unit: 'plates',
    kind: 'donation',
    price: 0,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(4),
    status: 'active',
    place: 'ballabgarh',
  },
  {
    ownerId: 'b_sweets',
    ownerName: 'Gupta Sweets & Bakery',
    ownerType: 'business',
    title: 'Fresh bread and buns',
    description: 'Baked this morning. Perfectly good tomorrow, but we bake fresh every day.',
    category: 'grains',
    quantity: 12,
    unit: 'packs',
    kind: 'sale',
    price: 20,
    originalPrice: 55,
    fulfilment: 'both',
    availableUntil: hoursFromNow(7),
    status: 'active',
    place: 'sector21c',
  },
  {
    ownerId: 'b_greens',
    ownerName: 'Fresh Greens Mandi',
    ownerType: 'business',
    title: 'Mixed vegetables — end of day',
    description:
      'Tomatoes, capsicum, spinach and beans. All good today, will not hold another two days.',
    category: 'vegetables',
    quantity: 6,
    unit: 'kg',
    kind: 'sale',
    price: 25,
    originalPrice: 70,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(3),
    status: 'active',
    place: 'oldFaridabad',
  },
  {
    ownerId: 'b_grand',
    ownerName: 'Hotel Grand Regency',
    ownerType: 'business',
    title: 'Buffet surplus — veg thali',
    description:
      'Untouched from the service counter, never plated. Paneer, dal, two sabzis, rice and roti.',
    category: 'other',
    quantity: 25,
    unit: 'plates',
    kind: 'donation',
    price: 0,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(5),
    status: 'active',
    place: 'sector15',
  },
  {
    ownerId: 'b_dairy',
    ownerName: 'Verma Dairy',
    ownerType: 'business',
    title: 'Paneer and curd',
    description: 'Today’s batch. Best before tomorrow evening, so it needs to move.',
    category: 'dairy',
    quantity: 4,
    unit: 'kg',
    kind: 'sale',
    price: 120,
    originalPrice: 320,
    fulfilment: 'both',
    availableUntil: hoursFromNow(9),
    status: 'active',
    place: 'nit',
  },
  {
    ownerId: 'b_hostel',
    ownerName: 'Manav Rachna Hostel Mess',
    ownerType: 'business',
    title: 'Cooked rice and rajma',
    description: 'Prepared for 60, about 20 portions uncollected. Still hot.',
    category: 'grains',
    quantity: 20,
    unit: 'portions',
    kind: 'donation',
    price: 0,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(2),
    status: 'active',
    place: 'sector21c',
  },
  {
    ownerId: 'b_fruits',
    ownerName: 'Sharma Fruit Corner',
    ownerType: 'business',
    title: 'Ripe bananas and papaya',
    description: 'Very ripe — good for shakes, smoothies or baking. Not for keeping.',
    category: 'fruits',
    quantity: 10,
    unit: 'kg',
    kind: 'sale',
    price: 15,
    originalPrice: 60,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(6),
    status: 'active',
    place: 'greenfield',
  },
  {
    ownerId: 'b_cafe',
    ownerName: 'Brew & Bite Café',
    ownerType: 'business',
    title: 'Sandwiches and pastries',
    description: 'Made fresh this morning. We do not carry anything over to the next day.',
    category: 'snacks',
    quantity: 15,
    unit: 'pcs',
    kind: 'sale',
    price: 35,
    originalPrice: 120,
    fulfilment: 'both',
    availableUntil: hoursFromNow(4),
    status: 'active',
    // Deliberately outside the 11 km default, so changing the radius
    // visibly changes the results rather than just re-ordering them.
    place: 'surajkund',
  },
  {
    ownerId: 'b_banquet',
    ownerName: 'Surajkund Banquets',
    ownerType: 'business',
    title: 'Wedding surplus — full meal',
    description:
      'Function finished early. Sealed containers, never served. Please bring vehicles — it is a lot.',
    category: 'other',
    quantity: 60,
    unit: 'plates',
    kind: 'donation',
    price: 0,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(3),
    status: 'active',
    place: 'surajkund',
  },
  {
    ownerId: 'b_kirana',
    ownerName: 'Singla Kirana Store',
    ownerType: 'business',
    title: 'Packaged snacks near date',
    description: 'Biscuits and namkeen, three weeks from the printed date. Sealed packs.',
    category: 'snacks',
    quantity: 30,
    unit: 'packs',
    kind: 'sale',
    price: 10,
    originalPrice: 40,
    fulfilment: 'pickup',
    availableUntil: daysFromNow(3),
    status: 'active',
    place: 'sector81',
  },
  {
    ownerId: 'b_juice',
    ownerName: 'Fresh Press Juicery',
    ownerType: 'business',
    title: 'Cold-pressed juice',
    description: 'Bottled today, 48-hour shelf life. Orange, mosambi and sugarcane.',
    category: 'beverages',
    quantity: 18,
    unit: 'pcs',
    kind: 'sale',
    price: 30,
    originalPrice: 90,
    fulfilment: 'both',
    availableUntil: hoursFromNow(11),
    status: 'active',
    place: 'nit',
  },
  {
    ownerId: 'b_dhaba',
    ownerName: 'Highway Dhaba 21',
    ownerType: 'business',
    title: 'Roti, sabzi and dal',
    description: 'Night surplus. Packed in foil trays, ready to carry.',
    category: 'other',
    quantity: 30,
    unit: 'portions',
    kind: 'donation',
    price: 0,
    fulfilment: 'pickup',
    availableUntil: hoursFromNow(8),
    status: 'active',
    place: 'sector81',
  },
];

function buildSeed(): Listing[] {
  return SEED.map((entry, index) => {
    const { place, ...rest } = entry;
    const spot = AREAS[place];
    return {
      ...rest,
      id: `l_seed_${index + 1}`,
      area: spot.area,
      location: { lat: spot.lat, lng: spot.lng },
      remainingQuantity: rest.quantity,
      // Staggered so "newest first" has something to sort by.
      createdAt: new Date(Date.now() - index * 23 * 60_000).toISOString(),
    };
  });
}

/* ---------------------------- Persistence ---------------------------- */

const LISTINGS_KEY = 'resqfood.demo-listings';
const CLAIMS_KEY = 'resqfood.demo-claims';
const SEED_STALE_AFTER_HOURS = 12;

type SavedListings = { seededAt: string; listings: Listing[] };

let listings: Listing[] | null = null;
let claims: Claim[] | null = null;

async function hydrate(): Promise<void> {
  if (listings && claims) return;

  try {
    const [rawListings, rawClaims] = await Promise.all([
      AsyncStorage.getItem(LISTINGS_KEY),
      AsyncStorage.getItem(CLAIMS_KEY),
    ]);

    if (rawListings) {
      const saved = JSON.parse(rawListings) as SavedListings;
      const ageHours = (Date.now() - new Date(saved.seededAt).getTime()) / 3_600_000;
      // Collection windows are only hours long, so stale seed data would be
      // a screen full of expired listings. Re-seed rather than show that.
      if (Array.isArray(saved.listings) && ageHours < SEED_STALE_AFTER_HOURS) {
        // Saved by an older build, before stock was tracked separately.
        listings = saved.listings.map((l) => ({ ...l, remainingQuantity: l.remainingQuantity ?? l.quantity }));
        claims = rawClaims ? (JSON.parse(rawClaims) as Claim[]) : [];
        return;
      }
    }
  } catch {
    // Unreadable storage just means we start from the seed data.
  }

  listings = buildSeed();
  claims = [];
  void persist();
}

async function persist(): Promise<void> {
  try {
    const payload: SavedListings = {
      seededAt: new Date().toISOString(),
      listings: listings ?? [],
    };
    await Promise.all([
      AsyncStorage.setItem(LISTINGS_KEY, JSON.stringify(payload)),
      AsyncStorage.setItem(CLAIMS_KEY, JSON.stringify(claims ?? [])),
    ]);
  } catch {
    // Best effort — a failed write must never break the action itself.
  }
}

/** Anything whose collection window has closed is no longer on offer. */
function withExpiry(list: Listing[]): Listing[] {
  const now = Date.now();
  return list.map((l) =>
    l.status === 'active' && new Date(l.availableUntil).getTime() < now
      ? { ...l, status: 'expired' as const }
      : l
  );
}

/* ------------------------------- API ------------------------------- */

export const mockMarketplace = {
  /** Drops the in-memory copy so the next read re-seeds. See mockInventory.clear. */
  clear(): void {
    listings = null;
    claims = null;
  },

  async list(): Promise<Listing[]> {
    await hydrate();
    await delay();
    listings = withExpiry(listings ?? []);
    return [...listings];
  },

  async get(id: string): Promise<Listing> {
    await hydrate();
    await delay(200);
    const found = (listings ?? []).find((l) => l.id === id);
    if (!found) throw new HttpError('That listing is no longer available.', 404);
    return { ...found };
  },

  async create(
    owner: User,
    input: Omit<Listing, 'id' | 'ownerId' | 'ownerName' | 'ownerType' | 'status' | 'createdAt' | 'remainingQuantity'>
  ): Promise<Listing> {
    await hydrate();
    await delay(600);
    const listing: Listing = {
      ...input,
      remainingQuantity: input.quantity,
      id: `l_${Date.now()}`,
      ownerId: owner.id,
      ownerName: owner.businessName || owner.name,
      ownerType: owner.accountType,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    listings = [listing, ...(listings ?? [])];
    void persist();
    return { ...listing };
  },

  async remove(ownerId: string, id: string): Promise<{ id: string }> {
    await hydrate();
    await delay(300);
    const found = (listings ?? []).find((l) => l.id === id);
    if (!found) throw new HttpError('That listing is no longer available.', 404);
    if (found.ownerId !== ownerId) {
      throw new HttpError('You can only take down your own listings.', 403);
    }
    listings = (listings ?? []).filter((l) => l.id !== id);
    void persist();
    return { id };
  },

  async claims(userId: string): Promise<Claim[]> {
    await hydrate();
    await delay(300);
    // Both sides of the transaction: what this account requested, and what
    // was requested from it.
    return (claims ?? []).filter((c) => c.claimantId === userId || c.ownerId === userId);
  },

  async claim(user: User, listingId: string, quantity: number): Promise<Claim> {
    await hydrate();
    await delay(700);

    const listing = (listings ?? []).find((l) => l.id === listingId);
    if (!listing) throw new HttpError('That listing is no longer available.', 404);
    if (listing.ownerId === user.id) {
      throw new HttpError('This is your own listing.', 400);
    }
    if (listing.status !== 'active') {
      throw new HttpError('Someone else got to this one first.', 409);
    }
    if (new Date(listing.availableUntil).getTime() < Date.now()) {
      throw new HttpError('The collection window for this listing has closed.', 409);
    }
    if (quantity < 1 || quantity > listing.remainingQuantity) {
      throw new HttpError(`Only ${listing.remainingQuantity} ${listing.unit} are available.`, 400);
    }

    const claim: Claim = {
      id: `c_${Date.now()}`,
      listingId: listing.id,
      listingTitle: listing.title,
      listingKind: listing.kind,
      claimantId: user.id,
      claimantName: user.businessName || user.name,
      ownerId: listing.ownerId,
      ownerName: listing.ownerName,
      area: listing.area,
      fulfilment: listing.fulfilment,
      quantity,
      unit: listing.unit,
      total: listing.price * quantity,
      status: 'pending',
      availableUntil: listing.availableUntil,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Taking part of a listing leaves the rest up; taking all of it reserves it.
    const remaining = listing.remainingQuantity - quantity;
    listings = (listings ?? []).map((l) =>
      l.id === listing.id
        ? { ...l, remainingQuantity: remaining, status: remaining === 0 ? ('reserved' as const) : l.status }
        : l
    );

    claims = [claim, ...(claims ?? [])];
    void persist();
    return { ...claim };
  },

  async updateClaim(userId: string, claimId: string, status: ClaimStatus): Promise<Claim> {
    await hydrate();
    await delay(400);

    const claim = (claims ?? []).find((c) => c.id === claimId);
    if (!claim) throw new HttpError('That request no longer exists.', 404);

    // Only the owner can accept or decline; only the claimant can cancel.
    const isOwner = claim.ownerId === userId;
    const isClaimant = claim.claimantId === userId;
    const ownerOnly: ClaimStatus[] = ['accepted', 'rejected'];

    if (ownerOnly.includes(status) && !isOwner) {
      throw new HttpError('Only the business that listed this can confirm it.', 403);
    }
    if (status === 'cancelled' && !isClaimant) {
      throw new HttpError('Only the person who requested this can cancel it.', 403);
    }
    if (!isOwner && !isClaimant) {
      throw new HttpError('This request is not yours.', 403);
    }

    const updated: Claim = { ...claim, status, updatedAt: new Date().toISOString() };
    claims = (claims ?? []).map((c) => (c.id === claimId ? updated : c));

    // A declined or cancelled request puts the food back on offer.
    if (status === 'rejected' || status === 'cancelled') {
      listings = (listings ?? []).map((l) =>
        l.id === claim.listingId
          ? {
              ...l,
              remainingQuantity: l.remainingQuantity + claim.quantity,
              // Only a listing that ran out reopens; a collected or expired one stays closed.
              status: l.status === 'reserved' ? ('active' as const) : l.status,
            }
          : l
      );
    }
    if (status === 'collected') {
      listings = (listings ?? []).map((l) =>
        l.id === claim.listingId && l.remainingQuantity === 0 ? { ...l, status: 'collected' as const } : l
      );
    }

    void persist();
    return updated;
  },
};
