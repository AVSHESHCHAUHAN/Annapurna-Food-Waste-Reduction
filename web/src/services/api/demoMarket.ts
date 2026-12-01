import { haversineKm, offset, type LatLng } from '../../utils/geo';
import { SAFETY_REASONS } from '../../lib/quality';
import { currentSession } from './currentSession';
import type { Claim, HomeDonation, Listing, MarketApi, NearbyListing, NewListing } from './market';
import { demoStore } from './demoStore';
import { AuthError, type User } from './types';

/**
 * Test mode only (pull-request previews): the marketplace on made-up data in
 * this tab, following the same rules the server will. Nothing is sent
 * anywhere and a reload starts again. Test businesses appear around wherever
 * the phone is, so distances look real.
 */

/** A plain picture for test listings: no photo host is needed. */
function testPhoto(emoji: string, hue: number): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">` +
    `<rect width="400" height="300" fill="hsl(${hue} 70% 88%)"/>` +
    `<circle cx="200" cy="150" r="95" fill="hsl(${hue} 60% 96%)"/>` +
    `<text x="200" y="185" font-size="110" text-anchor="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const SAMPLES: Array<
  Pick<Listing, 'kind' | 'title' | 'description' | 'foodType' | 'allergens' | 'temperature' | 'packed' | 'quantity' | 'price' | 'originalPrice' | 'ownerName' | 'tags' | 'offer' | 'offerNote'> & {
    km: number;
    bearing: number;
    hoursLeft: number;
    emoji: string;
    hue: number;
  }
> = [
  { kind: 'donation', title: 'Dal makhani and jeera rice', description: 'From tonight’s buffet, kept hot.', foodType: 'veg', allergens: ['dairy'], temperature: 'hot', packed: false, quantity: 40, price: 0, ownerName: 'Annapurna Caterers (test)', km: 1.8, bearing: 40, hoursLeft: 3, emoji: '🍛', hue: 35 },
  { kind: 'sale', title: 'Veg biryani boxes', description: 'Sealed boxes, cooked at 6 pm.', foodType: 'veg', allergens: [], temperature: 'hot', packed: true, quantity: 12, price: 60, originalPrice: 160, ownerName: 'Hotel Saffron (test)', offer: 'bogo', km: 2.6, bearing: 120, hoursLeft: 4, emoji: '🍚', hue: 25 },
  { kind: 'donation', title: 'Rotis and mixed vegetable', description: 'Hostel mess surplus.', foodType: 'veg', allergens: ['gluten'], temperature: 'room', packed: false, quantity: 60, price: 0, ownerName: 'Green Valley Hostel (test)', km: 4.2, bearing: 210, hoursLeft: 2, emoji: '🫓', hue: 90 },
  { kind: 'sale', title: 'Bakery assortment', description: 'Breads and buns from today.', foodType: 'egg', allergens: ['gluten', 'dairy'], temperature: 'room', packed: true, quantity: 20, price: 45, originalPrice: 120, ownerName: 'Morning Bake House (test)', km: 3.1, bearing: 300, hoursLeft: 10, emoji: '🍞', hue: 45 },
  { kind: 'sale', title: 'Chicken curry and rice', description: 'Restaurant portions.', foodType: 'nonveg', allergens: [], temperature: 'hot', packed: true, quantity: 8, price: 90, originalPrice: 240, ownerName: 'Sharma Dhaba (test)', offer: 'combo', offerNote: 'Curry + rice + salad', km: 6.5, bearing: 80, hoursLeft: 3, emoji: '🍲', hue: 15 },
  { kind: 'donation', title: 'Wedding buffet: paneer, pulao, salad', description: 'Large quantity — bring containers.', foodType: 'veg', allergens: ['dairy'], temperature: 'hot', packed: false, quantity: 150, price: 0, ownerName: 'Royal Banquets (test)', km: 9.4, bearing: 160, hoursLeft: 5, emoji: '🥘', hue: 10 },
  { kind: 'sale', title: 'Fruit salad cups', description: 'Chilled, packed this afternoon.', foodType: 'veg', allergens: [], temperature: 'chilled', packed: true, quantity: 15, price: 30, originalPrice: 80, ownerName: 'Green Leaf Café (test)', tags: ['healthy', 'no_oil', 'sugar_free'], km: 12.7, bearing: 260, hoursLeft: 6, emoji: '🥗', hue: 120 },
  { kind: 'donation', title: 'Khichdi', description: 'Simple and soft — good for children.', foodType: 'veg', allergens: [], temperature: 'hot', packed: false, quantity: 25, price: 0, ownerName: 'Seva Kitchen (test)', tags: ['healthy', 'low_oil', 'no_onion_garlic'], km: 0.9, bearing: 350, hoursLeft: 1, emoji: '🍲', hue: 50 },
];

const pad = (n: number) => String(n).padStart(4, '0');
const code4 = () => pad(Math.floor(Math.random() * 10_000));

/** Where test mode keeps its marketplace (also read by the test-mode impact figures). */
export const DEMO_MARKET_STORE = 'annapurna.demo.market';

export function createDemoMarket(delayMs = 250, me: () => User | undefined = () => currentSession.session?.user): MarketApi {
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const STORE = DEMO_MARKET_STORE;
  const saved = demoStore.load<{ listings: [string, Listing & { address: string }][]; claims: [string, Claim][]; seededAround: LatLng | null }>(STORE);
  const listings = new Map<string, Listing & { address: string }>(saved?.listings ?? []);
  const claims = new Map<string, Claim>(saved?.claims ?? []);
  let seededAround: LatLng | null = saved?.seededAround ?? null;
  const save = () => demoStore.save(STORE, { listings: [...listings.entries()], claims: [...claims.entries()], seededAround });

  const seed = (center: LatLng) => {
    if (seededAround) return;
    seededAround = center;
    const now = Date.now();
    SAMPLES.forEach((s, i) => {
      const id = `test-${i + 1}`;
      listings.set(id, {
        id,
        ownerId: `test-owner-${i + 1}`,
        ownerName: s.ownerName,
        ownerType: 'business',
        ownerVerified: true,
        kind: s.kind,
        title: s.title,
        description: s.description,
        foodType: s.foodType,
        allergens: s.allergens,
        temperature: s.temperature,
        packed: s.packed,
        quantity: s.quantity,
        remainingQuantity: s.quantity,
        price: s.price,
        originalPrice: s.originalPrice,
        cookedAt: new Date(now - 2 * 3_600_000).toISOString(),
        availableUntil: new Date(now + s.hoursLeft * 3_600_000).toISOString(),
        pickupUntil: new Date(now + Math.max(0.75, s.hoursLeft - 1) * 3_600_000).toISOString(),
        area: `Sector ${10 + i * 3} (test)`,
        address: `Shop ${i + 4}, Sector ${10 + i * 3} market (test address)`,
        location: offset(center, s.km, s.bearing),
        photos: [testPhoto(s.emoji, s.hue)],
        ...(s.tags ? { tags: s.tags } : {}),
        ...(s.offer ? { offer: s.offer, ...(s.offerNote ? { offerNote: s.offerNote } : {}) } : {}),
        status: 'active',
        createdAt: new Date(now - 3_600_000).toISOString(),
      });
    });
    save();
  };

  const user = (): User => {
    const u = me();
    if (!u) throw new AuthError('signedOut');
    return u;
  };

  const live = (l: Listing) => l.status === 'active' && Date.parse(l.availableUntil) > Date.now() && l.remainingQuantity > 0;
  const withDistance = (l: Listing, center: LatLng): NearbyListing => ({ ...strip(l), distanceKm: haversineKm(center, l.location) });
  const strip = (l: Listing & { address?: string }): Listing => {
    const { address, ...rest } = l;
    void address;
    return { ...rest };
  };

  /** Test mode: someone reserves part of a new listing, so a business can practise a pickup. */
  const simulateClaim = (listing: Listing & { address: string }) => {
    setTimeout(() => {
      const current = listings.get(listing.id);
      if (!current || !live(current)) return;
      const quantity = Math.max(1, Math.min(current.remainingQuantity, Math.ceil(current.quantity / 3)));
      current.remainingQuantity -= quantity;
      if (current.remainingQuantity === 0) current.status = 'reserved';
      const code = code4();
      const id = `claim-${crypto.randomUUID()}`;
      claims.set(id, {
        id,
        listingId: current.id,
        listingTitle: current.title,
        kind: current.kind,
        unit: current.itemKind === 'packaged' || current.itemKind === 'grocery' ? 'items' : (current.unit ?? 'servings'),
        ...(current.portionSize ? { portionSize: current.portionSize } : {}),
        photo: current.photos[0],
        claimantId: 'test-claimant',
        claimantName: current.kind === 'donation' ? 'Roti Bank Trust (test)' : 'Priya (test buyer)',
        ownerId: current.ownerId,
        ownerName: current.ownerName,
        quantity,
        total: current.price * quantity,
        originalTotal: current.kind === 'sale' && current.originalPrice ? current.originalPrice * quantity : undefined,
        status: 'reserved',
        pickupCode: code,
        demoCode: code,
        area: current.area,
        address: current.address,
        location: current.location,
        pickupUntil: current.pickupUntil,
        createdAt: new Date().toISOString(),
      });
      save();
    }, 15_000);
  };

  return {
    async nearby(center, radiusKm) {
      await wait();
      seed(center);
      return [...listings.values()]
        .filter(live)
        .map((l) => withDistance(l, center))
        .filter((l) => l.distanceKm <= radiusKm)
        .sort((a, b) => a.distanceKm - b.distanceKm);
    },

    async listing(id, center) {
      await wait();
      seed(center);
      const l = listings.get(id);
      if (!l) throw new AuthError('invalid', undefined, 'not_found');
      if (l.ownerType !== 'business') return withDistance(l, center);
      // Like the server: the business's rating travels with its food.
      const stars = [...claims.values()].filter((c) => c.ownerId === l.ownerId && c.review).map((c) => c.review?.stars ?? 0);
      const ownerRating = stars.length ? { average: Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10, count: stars.length } : { average: 0, count: 0 };
      return { ...withDistance(l, center), ownerRating };
    },

    async mine() {
      await wait();
      const u = user();
      return [...listings.values()].filter((l) => l.ownerId === u.id).map(strip).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async donateFromHome(input: HomeDonation) {
      await wait();
      const u = user();
      // The server's rules (postHomeDonation): households only, sealed, at most 5 live.
      if (u.accountType !== 'buyer') throw new AuthError('invalid', undefined, 'wrong_role');
      const mine = [...listings.values()].filter((l) => l.ownerId === u.id && live(l));
      if (mine.length >= 5) throw new AuthError('invalid', undefined, 'too_many_live');
      const id = `mine-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const listing: Listing & { address: string } = {
        id,
        ownerId: u.id,
        ownerName: u.name.trim().split(/\s+/)[0] || u.name,
        ownerType: 'buyer',
        ownerVerified: false,
        kind: 'donation',
        title: input.title,
        description: input.description,
        foodType: input.foodType,
        allergens: [],
        temperature: 'room',
        packed: true,
        quantity: input.quantity,
        remainingQuantity: input.quantity,
        price: 0,
        cookedAt: now,
        availableUntil: input.pickupUntil,
        pickupUntil: input.pickupUntil,
        area: input.area,
        address: input.address,
        location: input.location,
        photos: input.photos,
        itemKind: input.itemKind,
        bestBefore: input.bestBefore,
        weightKg: input.weightKg,
        status: 'active',
        createdAt: now,
      };
      listings.set(id, listing);
      save();
      simulateClaim(listing);
      return strip(listing);
    },
    async create(input: NewListing) {
      await wait();
      const u = user();
      // The server's permission table (config/permissions.ts).
      if (u.accountType !== 'business') throw new AuthError('invalid', undefined, 'wrong_role');
      if (u.verificationStatus !== 'verified') throw new AuthError('invalid', undefined, 'not_verified');
      if (input.kind === 'sale' && !/^\d{14}$/.test(u.fssaiNumber ?? '')) throw new AuthError('invalid', undefined, 'no_fssai');
      const id = `mine-${crypto.randomUUID()}`;
      const listing = {
        ...input,
        id,
        ownerId: u.id,
        ownerName: u.businessName || u.name,
        ownerType: u.accountType,
        ownerVerified: true,
        remainingQuantity: input.quantity,
        status: 'active' as const,
        createdAt: new Date().toISOString(),
      };
      listings.set(id, listing);
      save();
      simulateClaim(listing);
      return strip(listing);
    },

    async cancelListing(id) {
      await wait();
      const u = user();
      const l = listings.get(id);
      if (!l || l.ownerId !== u.id) throw new AuthError('invalid', undefined, 'not_found');
      l.status = 'cancelled';
      save();
      return strip(l);
    },

    async claim(listingId, quantity) {
      await wait();
      const u = user();
      const l = listings.get(listingId);
      if (!l) throw new AuthError('invalid', undefined, 'not_found');
      if (l.kind === 'donation' && u.accountType !== 'ngo') throw new AuthError('invalid', undefined, 'wrong_role');
      if (l.kind === 'donation' && u.verificationStatus !== 'verified') throw new AuthError('invalid', undefined, 'not_verified');
      if (l.kind === 'sale' && u.accountType === 'business') throw new AuthError('invalid', undefined, 'wrong_role');
      // One guarded step, like the server's atomic reserve: live, enough left.
      if (!live(l) || quantity < 1 || quantity > l.remainingQuantity) throw new AuthError('invalid', undefined, 'not_enough_left');
      if ([...claims.values()].some((c) => c.listingId === l.id && c.claimantId === u.id && c.status === 'reserved')) {
        throw new AuthError('invalid', undefined, 'already_claimed');
      }
      l.remainingQuantity -= quantity;
      if (l.remainingQuantity === 0) l.status = 'reserved';
      const id = `claim-${crypto.randomUUID()}`;
      const claim: Claim = {
        id,
        listingId: l.id,
        listingTitle: l.title,
        kind: l.kind,
        photo: l.photos[0],
        claimantId: u.id,
        claimantName: u.businessName || u.name,
        ownerId: l.ownerId,
        ownerName: l.ownerName,
        quantity,
        total: l.price * quantity,
        originalTotal: l.kind === 'sale' && l.originalPrice ? l.originalPrice * quantity : undefined,
        status: 'reserved',
        pickupCode: code4(),
        area: l.area,
        address: l.address,
        location: l.location,
        pickupUntil: l.pickupUntil,
        createdAt: new Date().toISOString(),
        // Like the server: the claim keeps what one portion is.
        unit: l.itemKind === 'packaged' || l.itemKind === 'grocery' ? 'items' : (l.unit ?? 'servings'),
        ...(l.portionSize ? { portionSize: l.portionSize } : {}),
      };
      claims.set(id, claim);
      save();
      return { ...claim };
    },

    async myClaims() {
      await wait();
      const u = user();
      return [...claims.values()].filter((c) => c.claimantId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((c) => ({ ...c }));
    },

    async claimById(claimId) {
      await wait();
      const u = user();
      const c = claims.get(claimId);
      if (!c || (c.claimantId !== u.id && c.ownerId !== u.id)) throw new AuthError('invalid', undefined, 'not_found');
      // Like the server: the business never receives the claimant's code.
      return c.claimantId === u.id ? { ...c } : { ...c, pickupCode: '' };
    },

    async incoming() {
      await wait();
      const u = user();
      return [...claims.values()]
        .filter((c) => c.ownerId === u.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => {
          // The business never sees the claimant's code (they type it at handover)…
          const { pickupCode, ...rest } = c;
          void pickupCode;
          // …except the test code, so the handover can be practised.
          return { ...rest, pickupCode: '' };
        });
    },

    async confirmPickup(claimId, code) {
      await wait();
      const u = user();
      const c = claims.get(claimId);
      if (!c || c.ownerId !== u.id) throw new AuthError('invalid', undefined, 'not_found');
      if (c.status !== 'reserved') throw new AuthError('invalid', undefined, 'not_reserved');
      if (code.trim() !== c.pickupCode) throw new AuthError('invalid', 'code', 'code_wrong');
      c.status = 'collected';
      c.collectedAt = new Date().toISOString();
      const l = listings.get(c.listingId);
      if (l && l.remainingQuantity === 0) l.status = 'collected';
      save();
      return { ...c, pickupCode: '' };
    },

    async cancelClaim(claimId) {
      await wait();
      const u = user();
      const c = claims.get(claimId);
      if (!c || c.claimantId !== u.id) throw new AuthError('invalid', undefined, 'not_found');
      if (c.status !== 'reserved') throw new AuthError('invalid', undefined, 'not_reserved');
      // Win the claim's own change first, then give the stock back (CLAUDE.md).
      c.status = 'cancelled';
      c.updatedAt = new Date().toISOString();
      const l = listings.get(c.listingId);
      if (l && l.status !== 'cancelled' && Date.parse(l.availableUntil) > Date.now()) {
        l.remainingQuantity += c.quantity;
        if (l.status === 'reserved') l.status = 'active';
      }
      save();
      return { ...c };
    },

    async refuseClaim(claimId, reason, note) {
      await wait();
      const u = user();
      const c = claims.get(claimId);
      if (!c || c.claimantId !== u.id || c.status !== 'reserved') throw new AuthError('invalid', undefined, 'not_reserved');
      if (reason === 'other' && !note?.trim()) throw new AuthError('invalid', 'note');
      // Like the server: refused food is not offered again; a safety reason takes the listing down.
      c.status = 'refused';
      c.refusedAt = new Date().toISOString();
      c.updatedAt = c.refusedAt;
      c.refusal = { reason, ...(note?.trim() ? { note: note.trim() } : {}) };
      if (SAFETY_REASONS.includes(reason)) {
        const l = listings.get(c.listingId);
        if (l) l.status = 'cancelled';
        for (const other of claims.values()) if (other.listingId === c.listingId && other.status === 'reserved') other.status = 'cancelled';
      }
      save();
      return { ...c };
    },

    async reviewClaim(claimId, stars, comment) {
      await wait();
      const u = user();
      const c = claims.get(claimId);
      if (!c || c.claimantId !== u.id || c.status !== 'collected' || c.review) throw new AuthError('invalid', undefined, 'cannot_review');
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new AuthError('invalid', 'stars');
      c.review = { stars, ...(comment?.trim() ? { comment: comment.trim() } : {}), at: new Date().toISOString() };
      save();
      return { ...c };
    },
  };
}
