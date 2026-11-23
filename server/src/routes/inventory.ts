import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../utils/errors.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { assertNotDataUri } from './media.js';
import type { Repositories } from '../db/repositories.js';
import type { ActivityKind, FoodItem } from '../types/index.js';

/**
 * Inventory routes, matching what the app already calls:
 *   GET    /inventory            POST /inventory
 *   GET    /inventory/activity
 *   GET    /inventory/:id        PATCH /inventory/:id
 *   DELETE /inventory/:id?reason=discarded|removed
 *
 * Every one is scoped to the signed-in user inside the repository, so there
 * is no route here that can read or change another account's food even if
 * someone guesses an id.
 */

const category = z.enum([
  'fruits',
  'vegetables',
  'dairy',
  'grains',
  'snacks',
  'beverages',
  'frozen',
  'other',
]);
const storage = z.enum(['fridge', 'freezer', 'pantry', 'counter']);
const isoDate = z.string().trim().min(4, 'A date is needed.');

const createSchema = z.object({
  name: z.string().trim().min(1, 'Give it a name.'),
  category,
  quantity: z.number().positive('Quantity has to be above zero.'),
  unit: z.string().trim().min(1),
  purchaseDate: isoDate,
  expiryDate: isoDate,
  storageLocation: storage,
  price: z.number().nonnegative().optional(),
  imageUrl: z.string().optional(),
  barcode: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

const patchSchema = createSchema.partial().extend({
  consumed: z.boolean().optional(),
});

/** What the DELETE `reason` decides, spelled out where it is easy to find. */
const reasonSchema = z.enum(['discarded', 'removed']).default('removed');

export function inventoryRoutes(repos: Repositories): Router {
  const router = Router();
  router.use(requireAuth(repos));

  /**
   * Writes one line to the food log.
   *
   * The log is what makes waste measurable at all: once something is thrown
   * out the row is gone, so counting bins by looking at the fridge is
   * impossible. `removed` is recorded too, and counted as neither saved nor
   * wasted — a row someone typed twice is not waste.
   */
  const log = (userId: string, item: FoodItem, kind: ActivityKind) =>
    repos.activity.record({
      userId,
      itemId: item.id,
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      unit: item.unit,
      price: item.price,
      kind,
      at: new Date().toISOString(),
    });

  router.get('/', async (req, res, next) => {
    try {
      res.json(await repos.food.listFor(currentUser(req).id));
    } catch (err) {
      next(err);
    }
  });

  // Declared before '/:id', or "activity" is read as an item id.
  router.get('/activity', async (req, res, next) => {
    try {
      res.json(await repos.activity.listFor(currentUser(req).id));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const item = await repos.food.findById(currentUser(req).id, String(req.params.id));
      if (!item) throw ApiError.notFound('That item is no longer in your inventory.');
      res.json(item);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = createSchema.parse(req.body);
      // A base64 image here would be ~160 KB in the document, returned on
      // every list request forever. See services/media/cloudinary.ts.
      assertNotDataUri(input.imageUrl);
      const userId = currentUser(req).id;
      const item = await repos.food.create(userId, input);
      await log(userId, item, 'added');
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const patch = patchSchema.parse(req.body);
      assertNotDataUri(patch.imageUrl);
      const userId = currentUser(req).id;
      const id = String(req.params.id);

      const before = await repos.food.findById(userId, id);
      if (!before) throw ApiError.notFound('That item is no longer in your inventory.');

      const updated = await repos.food.update(userId, id, patch);
      if (!updated) throw ApiError.notFound('That item is no longer in your inventory.');

      // Marking something used is the most important thing the log records,
      // so it is captured here rather than at the call site — every route
      // into it then counts the same way.
      if (patch.consumed === true && !before.consumed) {
        await log(userId, updated, 'consumed');
      } else if (patch.consumed === false && before.consumed) {
        // Putting an item back has to take the saved figure down with it, or
        // the numbers drift up every time someone corrects a mis-tap.
        await repos.activity.removeLastConsumed(userId, id);
      }

      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const reason = reasonSchema.parse(req.query.reason ?? undefined);
      const userId = currentUser(req).id;
      const id = String(req.params.id);

      const removed = await repos.food.remove(userId, id);
      if (!removed) throw ApiError.notFound('That item is no longer in your inventory.');

      await log(userId, removed, reason);
      res.json({ id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
