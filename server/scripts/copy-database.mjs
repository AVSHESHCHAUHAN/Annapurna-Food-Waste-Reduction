// Copies one database from one Azure DocumentDB cluster to another: every
// collection, its indexes FIRST (Azure: create indexes before data), then its
// documents. Refuses to write into a database that already has collections.
// Run where Node can reach both clusters (Azure Cloud Shell):
//   npm install mongodb@6
//   OLD_URI=... NEW_URI=... DB_NAME=annapurna node copy-database.mjs
import { MongoClient } from 'mongodb';

const { OLD_URI, NEW_URI } = process.env;
const DB_NAME = process.env.DB_NAME || 'annapurna';
if (!OLD_URI || !NEW_URI) throw new Error('Set OLD_URI and NEW_URI first.');
if (OLD_URI === NEW_URI) throw new Error('OLD_URI and NEW_URI are the same cluster.');

const from = new MongoClient(OLD_URI);
const to = new MongoClient(NEW_URI);
await from.connect();
await to.connect();
const source = from.db(DB_NAME);
const target = to.db(DB_NAME);

if ((await target.listCollections().toArray()).length) {
  console.error(`The new cluster already has collections in "${DB_NAME}". Nothing copied.`);
  process.exit(1);
}

let problems = 0;
for (const { name, type } of await source.listCollections().toArray()) {
  if (type !== 'collection' || name.startsWith('system.')) continue;
  await target.createCollection(name);
  // Same indexes, same options (unique, partial filters, 2dsphere), built while the collection is empty.
  const indexes = (await source.collection(name).listIndexes().toArray())
    .filter((i) => i.name !== '_id_')
    .map(({ v, ns, ...spec }) => spec);
  if (indexes.length) await target.collection(name).createIndexes(indexes);

  let batch = [];
  let copied = 0;
  for await (const doc of source.collection(name).find()) {
    batch.push(doc);
    if (batch.length === 500) {
      await target.collection(name).insertMany(batch);
      copied += batch.length;
      batch = [];
    }
  }
  if (batch.length) {
    await target.collection(name).insertMany(batch);
    copied += batch.length;
  }
  const [was, now] = [await source.collection(name).countDocuments(), await target.collection(name).countDocuments()];
  const ok = was === now;
  if (!ok) problems += 1;
  console.log(`${ok ? 'OK  ' : 'DIFF'} ${name}: ${was} -> ${now} documents, ${indexes.length} indexes`);
}

await from.close();
await to.close();
console.log(problems ? `\n${problems} collection(s) differ. Do NOT switch the server.` : '\nAll collections copied. Safe to switch the server.');
process.exitCode = problems ? 1 : 0;
