import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { EJSON } from 'bson';
import { env } from '../src/config/env.js';

/**
 * Loads the seed files into whichever cluster MONGODB_URI points at.
 *
 * Easier than five `mongoimport` runs, and it goes through the driver, so
 * the extended JSON (`$oid`, `$date`) is parsed by the same code Mongo uses
 * rather than landing as strings.
 *
 * This REPLACES the seeded documents. It deletes by the exact `_id`s in the
 * files rather than dropping collections — so re-running it is safe, and
 * anything you added yourself while testing survives.
 *
 * Run: npm run seed:import
 */

const COLLECTIONS = ['users', 'fooditems', 'activities', 'listings', 'claims'] as const;

async function main() {
  if (!env.mongodbUri) {
    console.error(
      '\nMONGODB_URI is not set.\n' +
        'Put your Atlas connection string in .env first:\n\n' +
        '  MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/resqfood\n'
    );
    process.exit(1);
  }

  const dir = join(process.cwd(), 'seed');
  if (!existsSync(join(dir, 'users.json'))) {
    console.error('\nNo seed files found. Run `npm run seed:generate` first.\n');
    process.exit(1);
  }

  console.log('Connecting…');
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 15_000 });
  const db = mongoose.connection.db;
  if (!db) throw new Error('Connected but no database selected — is a database name in the URI?');

  console.log(`Connected to "${db.databaseName}"\n`);

  for (const name of COLLECTIONS) {
    const raw = readFileSync(join(dir, `${name}.json`), 'utf8');
    // EJSON, not JSON.parse: it is what turns {"$oid": "..."} into a real
    // ObjectId. Plain JSON.parse would insert documents whose _id is an
    // object with an $oid key, and nothing would ever join.
    const docs = EJSON.parse(raw, { relaxed: false }) as Record<string, unknown>[];

    const collection = db.collection(name);
    const ids = docs.map((d) => d._id);

    const removed = await collection.deleteMany({ _id: { $in: ids } });
    const inserted = await collection.insertMany(docs, { ordered: false });

    console.log(
      `  ${name.padEnd(12)} +${String(inserted.insertedCount).padStart(3)} inserted` +
        (removed.deletedCount ? `  (${removed.deletedCount} replaced)` : '')
    );
  }

  // Creating the indexes here too, so a freshly imported cluster is ready
  // rather than working-but-slow until the server happens to start.
  console.log('\nIndexes…');
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('fooditems').createIndex({ userId: 1, expiryDate: 1 });
  await db.collection('activities').createIndex({ userId: 1, at: -1 });
  // The one that makes "within 11 km, nearest first" a query rather than a
  // full scan measured in Node.
  await db.collection('listings').createIndex({ location: '2dsphere' });
  await db.collection('listings').createIndex({ status: 1, availableUntil: 1 });
  await db.collection('claims').createIndex({ ownerId: 1, status: 1 });
  await db.collection('claims').createIndex({ claimantId: 1 });
  console.log('  done');

  console.log('\nSign in with any of these — password demo1234:');
  console.log('  consumer@demo.com   household');
  console.log('  business@demo.com   Sharma Restaurant');
  console.log('  ngo@demo.com        NGO\n');

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('\nImport failed:\n', err instanceof Error ? err.message : err, '\n');
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
