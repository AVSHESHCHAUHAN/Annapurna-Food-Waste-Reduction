import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectMongo, createMongoRepositories, disconnectMongo } from '../src/db/mongo/index.js';

/**
 * Proves the real database works, read-only. Run after `npm run seed:import`.
 *
 * Checks, in order: the connection, that every index the code relies on
 * exists, that a seeded account reads back through the real mapper, and that
 * the 11 km geo search returns rows — and returns MORE at 25 km, which proves
 * the radius excludes rather than re-sorts.
 *
 * The seeded listings expire 3–6 hours after `seed:generate`, so generate and
 * import right before running this.
 *
 * Run: npm run db:check
 */

const BALLABGARH = { lat: 28.3396, lng: 77.3216 };
let failures = 0;
const ok = (msg: string) => console.log(`  PASS  ${msg}`);
const bad = (msg: string) => {
  failures++;
  console.log(`  FAIL  ${msg}`);
};

async function main() {
  if (!env.mongodbUri) {
    console.error('\nMONGODB_URI is not set in .env — nothing to check.\n');
    process.exit(1);
  }

  console.log(`\nConnecting to database "${env.mongodbDb}"…`);
  const started = Date.now();
  await connectMongo();
  ok(`connected in ${Date.now() - started} ms`);

  const db = mongoose.connection.db!;
  const expected: Record<string, string[]> = {
    users: ['email_1'],
    listings: ['location_2dsphere', 'status_1_availableUntil_1'],
    claims: ['one_open_claim_per_listing', 'status_1_expiresAt_1'],
    fooditems: ['userId_1_expiryDate_1'],
    activities: ['userId_1_at_-1'],
  };
  console.log('\nCollections and indexes');
  for (const [name, needed] of Object.entries(expected)) {
    const coll = db.collection(name);
    const count = await coll.countDocuments();
    const indexes = await coll.indexes();
    const names = indexes.map((i) => i.name);
    const missing = needed.filter((n) => !names.includes(n));
    if (missing.length) bad(`${name}: ${count} docs, MISSING index ${missing.join(', ')}`);
    else ok(`${name}: ${count} docs, indexes ${needed.join(', ')}`);
    const partial = indexes.find((i) => i.name === 'one_open_claim_per_listing');
    if (partial && !(partial.unique && partial.partialFilterExpression)) {
      bad('claims: one_open_claim_per_listing exists but is not a partial unique index');
    }
  }

  const repos = createMongoRepositories();

  console.log('\nRead path');
  const business = await repos.users.findByEmail('business@demo.com');
  if (business?.verificationStatus === 'verified' && typeof business.id === 'string') {
    ok(`business@demo.com reads back: ${business.businessName}, ${business.verificationStatus}, id ${business.id}`);
  } else {
    bad('business@demo.com missing or not verified — run npm run seed:import');
  }

  console.log('\nGeo search from Ballabgarh');
  const now = new Date().toISOString();
  const near = await repos.listings.nearby(BALLABGARH, 11, now);
  const far = await repos.listings.nearby(BALLABGARH, 25, now);
  for (const l of near) console.log(`        ${l.distanceKm.toFixed(1).padStart(5)} km  ${l.title}`);
  if (near.length === 0) {
    bad('11 km search returned nothing. If the seed is older than ~3 hours its listings have expired: run seed:generate and seed:import again. Otherwise the [longitude, latitude] order is wrong.');
  } else {
    ok(`11 km: ${near.length} listings, nearest first`);
  }
  const sorted = near.every((l, i) => i === 0 || near[i - 1]!.distanceKm <= l.distanceKm);
  if (sorted) ok('results are sorted nearest first');
  else bad('results are NOT sorted by distance');
  if (far.length > near.length) ok(`25 km: ${far.length} listings — the radius excludes, not just re-sorts`);
  else bad(`25 km returned ${far.length}, not more than 11 km — the Surajkund listing should only appear at 25 km`);

  await disconnectMongo();
  console.log(failures ? `\n${failures} check(s) FAILED\n` : '\nAll checks passed.\n');
  process.exit(failures ? 1 : 0);
}

main().catch(async (err) => {
  console.error('\nCheck failed:\n', err instanceof Error ? err.message : err, '\n');
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
