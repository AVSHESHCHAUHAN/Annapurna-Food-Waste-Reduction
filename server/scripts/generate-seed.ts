import bcrypt from 'bcryptjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLAIM_HOLD_MINUTES } from '../src/config/marketplace.js';

/**
 * Builds the seed files.
 *
 * Output is MongoDB Extended JSON, which is what `mongoimport` and Compass
 * both read. That means `{"$oid": "..."}` for ids and `{"$date": "..."}` for
 * real Date fields — plain strings there would import as strings, the refs
 * would not join, and `createdAt` would not sort.
 *
 * Dates that the app treats as text (expiryDate, purchaseDate, availableUntil)
 * stay strings on purpose: that is what the schema says and what the client
 * parses.
 *
 * Run: npm run seed:generate
 */

const OUT = join(process.cwd(), 'seed');

const oid = (hex: string) => ({ $oid: hex });
const date = (iso: string) => ({ $date: iso });

/** Fixed ids so the collections reference each other and re-running is idempotent. */
const ID = {
  consumer: '65a1000000000000000000c1',
  business: '65a1000000000000000000b1',
  ngo: '65a1000000000000000000e1',
  tandoor: '65a1000000000000000000b2',
  mandi: '65a1000000000000000000b3',
  hotel: '65a1000000000000000000b4',
};

/** An ObjectId is 24 hex characters. Anything else fails to import. */
const seedId = (prefix: string, index: number) => `${prefix}${String(index).padStart(20, '0')}`;

const now = Date.now();
const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Relative to the day you import, so nothing arrives already expired. */
const daysOut = (n: number) => new Date(now + n * DAY).toISOString();
const hoursOut = (n: number) => new Date(now + n * HOUR).toISOString();
const daysAgo = (n: number) => new Date(now - n * DAY).toISOString();

/**
 * Every demo account uses this password. It is a demo credential in a seed
 * file, not a secret — but it is hashed all the same, because the app checks
 * a hash and a plaintext field here would simply fail to log in.
 */
const DEMO_PASSWORD = 'demo1234';

/**
 * Every seeded business is already approved, so the listings below are ones
 * a real server would have allowed. The FSSAI numbers are obviously fake
 * (10000000000001…) so nobody mistakes them for a real licence.
 */
const verifiedBusiness = (fssaiNumber: string, verifiedDaysAgo: number) => ({
  verificationStatus: 'verified',
  fssaiNumber,
  verifiedAt: daysAgo(verifiedDaysAgo),
  pushTokens: [],
});

const minutesAgo = (n: number) => new Date(now - n * 60_000).toISOString();
const holdFrom = (kind: 'sale' | 'donation', createdIso: string) =>
  new Date(new Date(createdIso).getTime() + CLAIM_HOLD_MINUTES[kind] * 60_000).toISOString();

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const users = [
    {
      _id: oid(ID.consumer),
      name: 'Rohit',
      email: 'consumer@demo.com',
      passwordHash,
      // Demo accounts sign in straight away; real ones verify by email code.
      emailVerified: true,
      phone: '9876543210',
      accountType: 'consumer',
      verificationStatus: 'verified',
      pushTokens: [],
      createdAt: date(daysAgo(40)),
    },
    {
      _id: oid(ID.business),
      name: 'Anil Sharma',
      email: 'business@demo.com',
      passwordHash,
      // Demo accounts sign in straight away; real ones verify by email code.
      emailVerified: true,
      phone: '9876543211',
      accountType: 'business',
      businessName: 'Sharma Restaurant',
      ...verifiedBusiness('10000000000001', 36),
      createdAt: date(daysAgo(38)),
    },
    {
      _id: oid(ID.ngo),
      name: 'Meena Kapoor',
      email: 'ngo@demo.com',
      passwordHash,
      // Demo accounts sign in straight away; real ones verify by email code.
      emailVerified: true,
      phone: '9876543212',
      accountType: 'ngo',
      registrationId: 'NGO-DEMO-001',
      verificationStatus: 'verified',
      verifiedAt: daysAgo(33),
      pushTokens: [],
      createdAt: date(daysAgo(35)),
    },
    {
      _id: oid(ID.tandoor),
      name: 'Harpreet Singh',
      email: 'tandoor@demo.com',
      passwordHash,
      // Demo accounts sign in straight away; real ones verify by email code.
      emailVerified: true,
      phone: '9876543213',
      accountType: 'business',
      businessName: 'Punjabi Tandoor',
      ...verifiedBusiness('10000000000002', 28),
      createdAt: date(daysAgo(30)),
    },
    {
      _id: oid(ID.mandi),
      name: 'Vikas Gupta',
      email: 'mandi@demo.com',
      passwordHash,
      // Demo accounts sign in straight away; real ones verify by email code.
      emailVerified: true,
      phone: '9876543214',
      accountType: 'business',
      businessName: 'Fresh Greens Mandi',
      ...verifiedBusiness('10000000000003', 26),
      createdAt: date(daysAgo(28)),
    },
    {
      _id: oid(ID.hotel),
      name: 'Priya Nair',
      email: 'hotel@demo.com',
      passwordHash,
      // Demo accounts sign in straight away; real ones verify by email code.
      emailVerified: true,
      phone: '9876543215',
      accountType: 'business',
      businessName: 'Hotel Grand Regency',
      ...verifiedBusiness('10000000000004', 23),
      createdAt: date(daysAgo(25)),
    },
  ];

  /** Spread across fresh / expiring / expired so every state is represented. */
  const foodSeed: [string, string, number, string, number, number, string, number][] = [
    // name, category, quantity, unit, purchasedDaysAgo, expiresInDays, storage, price
    ['Milk', 'dairy', 1, 'L', 4, 1, 'fridge', 68],
    ['Spinach', 'vegetables', 250, 'g', 3, 0, 'fridge', 40],
    ['Bread', 'grains', 1, 'loaf', 2, 2, 'counter', 55],
    ['Tomatoes', 'vegetables', 500, 'g', 2, 3, 'fridge', 30],
    ['Paneer', 'dairy', 200, 'g', 1, 4, 'fridge', 90],
    ['Bananas', 'fruits', 6, 'pcs', 3, -1, 'counter', 50],
    ['Curd', 'dairy', 400, 'g', 5, -2, 'fridge', 45],
    ['Basmati Rice', 'grains', 5, 'kg', 20, 240, 'pantry', 620],
    ['Frozen Peas', 'frozen', 500, 'g', 12, 120, 'freezer', 110],
    ['Orange Juice', 'beverages', 1, 'L', 2, 6, 'fridge', 130],
    ['Apples', 'fruits', 4, 'pcs', 5, 8, 'fridge', 160],
    ['Biscuits', 'snacks', 2, 'packs', 8, 90, 'pantry', 60],
  ];

  const fooditems = foodSeed.map(
    ([name, category, quantity, unit, bought, expires, storageLocation, price], i) => ({
      _id: oid(seedId('65a2', i)),
      userId: oid(ID.consumer),
      name,
      category,
      quantity,
      unit,
      purchaseDate: daysAgo(bought),
      expiryDate: daysOut(expires),
      storageLocation,
      price,
      consumed: false,
      createdAt: date(daysAgo(bought)),
    })
  );

  /** Three weeks of history, so the impact screen has something to draw. */
  const activitySeed: [number, string, string, string, number, string, number][] = [
    // daysAgo, kind, name, category, quantity, unit, price
    [1, 'consumed', 'Onions', 'vegetables', 1, 'kg', 45],
    [2, 'consumed', 'Eggs', 'other', 12, 'pcs', 96],
    [3, 'discarded', 'Coriander', 'vegetables', 100, 'g', 20],
    [4, 'consumed', 'Chapati flour', 'grains', 5, 'kg', 250],
    [5, 'consumed', 'Tomatoes', 'vegetables', 500, 'g', 30],
    [6, 'discarded', 'Curd', 'dairy', 200, 'g', 25],
    [8, 'consumed', 'Milk', 'dairy', 1, 'L', 68],
    [9, 'consumed', 'Apples', 'fruits', 4, 'pcs', 160],
    [10, 'discarded', 'Spinach', 'vegetables', 250, 'g', 40],
    [11, 'consumed', 'Bread', 'grains', 1, 'loaf', 55],
    [13, 'consumed', 'Paneer', 'dairy', 200, 'g', 90],
    [14, 'discarded', 'Bananas', 'fruits', 3, 'pcs', 25],
    [15, 'consumed', 'Rice', 'grains', 2, 'kg', 180],
    [17, 'consumed', 'Curd', 'dairy', 400, 'g', 45],
    [18, 'discarded', 'Capsicum', 'vegetables', 200, 'g', 35],
    [20, 'consumed', 'Orange juice', 'beverages', 1, 'L', 130],
    [21, 'consumed', 'Frozen peas', 'frozen', 500, 'g', 110],
  ];

  const activities = activitySeed.map(([ago, kind, name, category, quantity, unit, price], i) => ({
    _id: oid(seedId('65a3', i)),
    userId: oid(ID.consumer),
    itemId: `seed_${i}`,
    name,
    category,
    quantity,
    unit,
    price,
    kind,
    at: daysAgo(ago),
  }));

  /**
   * Real areas around Faridabad, so the distance filter has something honest
   * to do. Note the coordinate order in `coordinates`: [longitude, latitude].
   * That is what 2dsphere requires and it is the reverse of how everyone says
   * it out loud — the single most common way a geo query silently returns
   * nothing.
   */
  const AREAS = {
    ballabgarh: { area: 'Ballabgarh', lat: 28.3396, lng: 77.3216 },
    sector21c: { area: 'Sector 21C', lat: 28.3624, lng: 77.3178 },
    oldFaridabad: { area: 'Old Faridabad', lat: 28.3924, lng: 77.3184 },
    nit: { area: 'NIT Faridabad', lat: 28.3803, lng: 77.2986 },
    sector15: { area: 'Sector 15', lat: 28.4021, lng: 77.3089 },
    surajkund: { area: 'Surajkund', lat: 28.4698, lng: 77.2856 },
  };

  const listingSeed: {
    owner: string;
    ownerName: string;
    title: string;
    description: string;
    category: string;
    quantity: number;
    unit: string;
    kind: 'sale' | 'donation';
    price: number;
    originalPrice?: number;
    fulfilment: string;
    hours: number;
    place: keyof typeof AREAS;
    /** Already booked by the seeded claims below, so the numbers agree. */
    booked?: number;
  }[] = [
    {
      owner: ID.business,
      ownerName: 'Sharma Restaurant',
      title: 'Paneer butter masala with naan',
      description: 'Cooked for a booking that turned up smaller than expected. Never served.',
      category: 'other',
      quantity: 12,
      unit: 'portions',
      kind: 'sale',
      price: 60,
      originalPrice: 220,
      fulfilment: 'both',
      hours: 5,
      place: 'ballabgarh',
    },
    {
      owner: ID.business,
      ownerName: 'Sharma Restaurant',
      title: 'Veg biryani — party surplus',
      description: 'Sealed trays from an evening function. Enough for about thirty people.',
      category: 'grains',
      quantity: 30,
      unit: 'plates',
      kind: 'donation',
      price: 0,
      fulfilment: 'pickup',
      hours: 4,
      place: 'ballabgarh',
    },
    {
      owner: ID.tandoor,
      ownerName: 'Punjabi Tandoor',
      title: 'Dal makhani and rice',
      description: 'Made this morning, kept hot all day. Eight portions left after the lunch rush.',
      category: 'grains',
      quantity: 8,
      unit: 'portions',
      kind: 'sale',
      price: 40,
      originalPrice: 160,
      fulfilment: 'pickup',
      hours: 4,
      place: 'sector21c',
      booked: 2, // the pending claim below
    },
    {
      owner: ID.mandi,
      ownerName: 'Fresh Greens Mandi',
      title: 'Mixed vegetables — end of day',
      description: 'Tomatoes, capsicum, spinach and beans. Good today, will not hold two days.',
      category: 'vegetables',
      quantity: 6,
      unit: 'kg',
      kind: 'sale',
      price: 25,
      originalPrice: 70,
      fulfilment: 'pickup',
      hours: 3,
      place: 'oldFaridabad',
    },
    {
      owner: ID.hotel,
      ownerName: 'Hotel Grand Regency',
      title: 'Buffet surplus — veg thali',
      description: 'Untouched from the service counter, never plated. Paneer, dal, rice and roti.',
      category: 'other',
      quantity: 25,
      unit: 'plates',
      kind: 'donation',
      price: 0,
      fulfilment: 'pickup',
      hours: 5,
      place: 'sector15',
      booked: 25, // the accepted NGO claim below — all of it
    },
    {
      owner: ID.hotel,
      ownerName: 'Hotel Grand Regency',
      title: 'Wedding surplus — full meal',
      description: 'Function finished early. Sealed containers. Please bring vehicles.',
      category: 'other',
      quantity: 60,
      unit: 'plates',
      kind: 'donation',
      price: 0,
      fulfilment: 'pickup',
      // Outside the 11 km default on purpose, so widening the radius
      // visibly changes the results instead of just re-ordering them.
      hours: 3,
      place: 'surajkund',
    },
    {
      owner: ID.mandi,
      ownerName: 'Fresh Greens Mandi',
      title: 'Ripe bananas and papaya',
      description: 'Very ripe — good for shakes or baking. Not for keeping.',
      category: 'fruits',
      quantity: 10,
      unit: 'kg',
      kind: 'sale',
      price: 15,
      originalPrice: 60,
      fulfilment: 'pickup',
      hours: 6,
      place: 'nit',
    },
  ];

  const listings = listingSeed.map((l, i) => {
    const spot = AREAS[l.place];
    const remainingQuantity = l.quantity - (l.booked ?? 0);
    return {
      _id: oid(seedId('65a4', i)),
      ownerId: oid(l.owner),
      ownerName: l.ownerName,
      ownerType: 'business',
      title: l.title,
      description: l.description,
      category: l.category,
      quantity: l.quantity,
      remainingQuantity,
      unit: l.unit,
      kind: l.kind,
      price: l.price,
      ...(l.originalPrice ? { originalPrice: l.originalPrice } : {}),
      location: { type: 'Point', coordinates: [spot.lng, spot.lat] },
      area: spot.area,
      fulfilment: l.fulfilment,
      availableUntil: hoursOut(l.hours),
      status: remainingQuantity > 0 ? 'active' : 'reserved',
      createdAt: date(new Date(now - i * 23 * 60_000).toISOString()),
    };
  });

  /** One of each interesting state, so the tracker has something to show. */
  const pendingAt = minutesAgo(5); // inside the 15-minute sale hold
  const acceptedCreatedAt = minutesAgo(90);
  const claims = [
    {
      _id: oid('65a500000000000000000001'),
      listingId: oid(seedId('65a4', 2)), // Dal makhani, Punjabi Tandoor
      listingTitle: 'Dal makhani and rice',
      listingKind: 'sale',
      claimantId: oid(ID.consumer),
      claimantName: 'Rohit',
      ownerId: oid(ID.tandoor),
      ownerName: 'Punjabi Tandoor',
      area: 'Sector 21C',
      fulfilment: 'pickup',
      quantity: 2,
      unit: 'portions',
      total: 80,
      status: 'pending',
      open: true,
      availableUntil: hoursOut(4),
      expiresAt: holdFrom('sale', pendingAt),
      createdAt: date(pendingAt),
      updatedAt: date(pendingAt),
    },
    {
      _id: oid('65a500000000000000000002'),
      listingId: oid(seedId('65a4', 4)), // Buffet surplus, Hotel Grand Regency
      listingTitle: 'Buffet surplus — veg thali',
      listingKind: 'donation',
      claimantId: oid(ID.ngo),
      claimantName: 'Meena Kapoor',
      ownerId: oid(ID.hotel),
      ownerName: 'Hotel Grand Regency',
      area: 'Sector 15',
      fulfilment: 'pickup',
      quantity: 25,
      unit: 'plates',
      total: 0,
      status: 'accepted',
      open: true,
      availableUntil: hoursOut(5),
      expiresAt: holdFrom('donation', acceptedCreatedAt),
      // Revealed because it was accepted. No pickupAddress: listings do not
      // carry an address yet. Where it comes from is a step 3 decision.
      claimantPhone: '9876543212',
      ownerPhone: '9876543215',
      pickupLocation: { lat: AREAS.sector15.lat, lng: AREAS.sector15.lng },
      pickupCode: '4821',
      createdAt: date(acceptedCreatedAt),
      updatedAt: date(new Date(now - 40 * 60_000).toISOString()),
    },
  ];

  mkdirSync(OUT, { recursive: true });

  const files: [string, unknown[]][] = [
    ['users', users],
    ['fooditems', fooditems],
    ['activities', activities],
    ['listings', listings],
    ['claims', claims],
  ];

  for (const [name, rows] of files) {
    writeFileSync(join(OUT, `${name}.json`), JSON.stringify(rows, null, 2) + '\n');
    console.log(`  seed/${name}.json  ${String(rows.length).padStart(3)} documents`);
  }

  console.log(`\nDemo password for every seeded account: ${DEMO_PASSWORD}`);
  console.log('Import with:  npm run seed:import   (needs MONGODB_URI in .env)');
  console.log('or per file:  mongoimport --uri "$MONGODB_URI" --collection users --file seed/users.json --jsonArray\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
