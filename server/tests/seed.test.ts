import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EJSON } from 'bson';
import type { Model } from 'mongoose';
import { ActivityModel, ClaimModel, FoodModel, ListingModel, UserModel } from '../src/db/mongo/models.js';

/**
 * The seed files against the real Mongoose schemas — no database needed.
 *
 * This is the only coverage the Mongo side gets in this sandbox: it proves
 * the schemas accept what the seed writes (required fields, enums, the
 * FSSAI and pickup-code formats, the [lng, lat] validator). It does not
 * prove queries or indexes behave.
 */

const load = (name: string) =>
  EJSON.parse(readFileSync(join(process.cwd(), 'seed', `${name}.json`), 'utf8'), { relaxed: false }) as Record<
    string,
    unknown
  >[];

const FILES: [string, Model<Record<string, unknown>>][] = [
  ['users', UserModel],
  ['fooditems', FoodModel],
  ['activities', ActivityModel],
  ['listings', ListingModel],
  ['claims', ClaimModel],
];

describe('seed', () => {
  for (const [name, M] of FILES) {
    test(`every document in ${name}.json passes its schema`, () => {
      for (const doc of load(name)) {
        const err = new M(doc).validateSync();
        assert.equal(err, undefined, `${name} ${String(doc._id)}: ${err?.message}`);
      }
    });
  }

  test('every user has a verification status; every business is verified with an FSSAI number', () => {
    for (const u of load('users')) {
      assert.ok(u.verificationStatus, String(u.email));
      if (u.accountType === 'business') {
        assert.equal(u.verificationStatus, 'verified');
        assert.match(String(u.fssaiNumber), /^\d{14}$/);
      }
    }
  });

  test('listing points are [longitude, latitude] — Faridabad is lng ~77, lat ~28', () => {
    for (const l of load('listings')) {
      const [lng = NaN, lat = NaN] = (l.location as { coordinates: unknown[] }).coordinates.map(Number);
      assert.ok(lng > 76 && lng < 78 && lat > 27 && lat < 29, `${String(l.title)}: [${lng}, ${lat}]`);
    }
  });

  test('remainingQuantity = quantity minus what the open seed claims hold', () => {
    const claims = load('claims').filter((c) => c.open === true);
    for (const l of load('listings')) {
      const held = claims
        .filter((c) => String(c.listingId) === String(l._id))
        .reduce((sum, c) => sum + Number(c.quantity), 0);
      // Strict EJSON gives Int32 objects, not numbers — hence Number().
      const remaining = Number(l.remainingQuantity);
      assert.equal(remaining, Number(l.quantity) - held, String(l.title));
      assert.equal(l.status, remaining === 0 ? 'reserved' : 'active', String(l.title));
    }
  });

  test('only an accepted claim carries phones and a pickup code', () => {
    for (const c of load('claims')) {
      const revealed = Boolean(c.claimantPhone || c.ownerPhone || c.pickupCode || c.pickupLocation);
      assert.equal(revealed, c.status === 'accepted', String(c._id));
    }
  });
});
