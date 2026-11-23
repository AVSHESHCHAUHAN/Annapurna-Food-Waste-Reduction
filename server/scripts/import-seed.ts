import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { EJSON } from 'bson';
import { env } from '../src/config/env.js';
import { ALL_MODELS, connectMongo, ensureIndexes } from '../src/db/mongo/index.js';
import { DEVELOPMENT_DATABASES } from '../src/config/env.js';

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
        'Put your Azure DocumentDB connection string in .env first (see .env.example).\n'
    );
    process.exit(1);
  }

  const dir = join(process.cwd(), 'seed');
  if (!existsSync(join(dir, 'users.json'))) {
    console.error('\nNo seed files found. Run `npm run seed:generate` first.\n');
    process.exit(1);
  }

  console.log('Connecting…');
  await connectMongo();
  const db = mongoose.connection.db;
  if (!db) throw new Error('Connected but no database selected — is a database name in the URI?');

  console.log(`Connected to "${db.databaseName}"\n`);

  // Demo accounts (password demo1234) never go into a live database.
  if (!DEVELOPMENT_DATABASES.includes(db.databaseName)) {
    console.error(
      `\nRefusing to load demo data into "${db.databaseName}". ` +
        `Demo data only goes into ${DEVELOPMENT_DATABASES.join(' or ')} (set MONGODB_DB).\n`
    );
    await mongoose.disconnect();
    process.exit(1);
  }

  /*
   * Indexes FIRST, data second.
   *
   * On Cosmos (RU-based API) a unique index can only be created on an empty
   * collection, so indexing after the import fails there. On every flavour,
   * creating the partial unique claim index first means the seed itself is
   * checked against it.
   *
   * The index list is read from the schemas in models.ts — one source of
   * truth — rather than repeated here by hand and allowed to drift.
   */
  console.log('Indexes…');
  await ensureIndexes();
  console.log(`  ${ALL_MODELS.map((m) => m.collection.collectionName).join(', ')}: ok\n`);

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

  console.log('\nSign in with any of these — password demo1234:');
  console.log('  consumer@demo.com   buyer');
  console.log('  business@demo.com   Sharma Restaurant');
  console.log('  ngo@demo.com        NGO\n');

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('\nImport failed:\n', err instanceof Error ? err.message : err, '\n');
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
