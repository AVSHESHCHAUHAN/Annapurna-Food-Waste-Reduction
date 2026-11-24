import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { ALL_MODELS, ensureIndexes, type Indexable } from '../src/db/mongo/index.js';
import { PRODUCTION, startWith } from './start-env.js';

/**
 * Which database the server may use, and that it never starts without its
 * indexes. No database is needed: the rules are checked at startup, and the
 * index step is driven with fake models.
 */

describe('which database production may use', () => {
  test('development defaults to the demo database', () => {
    const result = startWith({});
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^DB=resqfood$/m);
  });

  test('production must name its database', () => {
    const result = startWith({ ...PRODUCTION, MONGODB_DB: '' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /MONGODB_DB is not set/);
  });

  test('production refuses the development databases (demo accounts with a published password)', () => {
    for (const name of ['resqfood', 'resqfood_test']) {
      const result = startWith({ ...PRODUCTION, MONGODB_DB: name });
      assert.notEqual(result.status, 0, `started on "${name}"`);
      assert.match(result.stderr, /is a development database/);
    }
  });

  test('production starts on its own database', () => {
    const result = startWith(PRODUCTION);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^DB=annapurna$/m);
    assert.match(result.stdout, /database "annapurna"/);
  });
});

function fakeModel(name: string, calls: string[], fail?: { collection?: Error; indexes?: Error }): Indexable {
  return {
    collection: { collectionName: name },
    async createCollection() {
      calls.push(`collection ${name}`);
      if (fail?.collection) throw fail.collection;
    },
    async createIndexes() {
      calls.push(`indexes ${name}`);
      if (fail?.indexes) throw fail.indexes;
    },
  };
}

describe('indexes before the server starts', () => {
  test('creates each collection, then its indexes, in order', async () => {
    const calls: string[] = [];
    await ensureIndexes([fakeModel('users', calls), fakeModel('claims', calls)]);
    assert.deepEqual(calls, ['collection users', 'indexes users', 'collection claims', 'indexes claims']);
  });

  test('a collection that already exists is fine', async () => {
    const calls: string[] = [];
    await ensureIndexes([fakeModel('users', calls, { collection: new Error('NamespaceExists') })]);
    assert.deepEqual(calls, ['collection users', 'indexes users']);
  });

  test('an index that cannot be made stops startup, naming the collection', async () => {
    const calls: string[] = [];
    await assert.rejects(
      ensureIndexes([
        fakeModel('claims', calls, { indexes: new Error('partial filter not supported') }),
        fakeModel('users', calls),
      ]),
      /Indexes on "claims" could not be created: partial filter not supported/
    );
    assert.deepEqual(calls, ['collection claims', 'indexes claims'], 'stopped at the first failure');
  });

  test('the list covers every model, so no collection starts without its indexes', () => {
    const listed = ALL_MODELS.map((m) => m.modelName).sort();
    assert.deepEqual(listed, [...mongoose.modelNames()].sort());
  });
});

test('the server builds its indexes right after connecting, before it serves anything', async () => {
  // Startup against a real database cannot run here; this pins the order.
  const { readFileSync } = await import('node:fs');
  const source = readFileSync('src/index.ts', 'utf8');
  assert.match(source, /await connectMongo\(\);\s*await ensureIndexes\(\);\s*repos = createMongoRepositories\(\);/);
});
