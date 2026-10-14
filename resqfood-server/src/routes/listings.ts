import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../utils/errors.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { assertNotDataUri } from './media.js';
import type { Repositories } from '../db/repositories.js';
import type { StoredUser } from '../types/index.js';

/**
 * Listings, matching what the app calls:
 *   GET    /listings?lat=&lng=&radiusKm=   nearby, nearest first, with distanceKm
 *   GET    /listings/mine                  the signed-in business's own, any status
 *   GET    /listings/:id
 *   POST   /listings                       verified businesses only
 *   DELETE /listings/:id                   owner only
 *
 * Distance is computed by the database for this request and never stored.
 * Listings themselves are public: everything private (phones, exact pickup
 * point) lives on the claim and is revealed only after acceptance.
 */

const MAX_RADIUS_KM = 50;
const MAX_LISTING_HOURS = 72;

const nearbySchema = z.object({
  lat: z.coerce.number().min(-90, 'lat must be a latitude.').max(90, 'lat must be a latitude.'),
  lng: z.coerce.number().min(-180, 'lng must be a longitude.').max(180, 'lng must be a longitude.'),
  radiusKm: z.coerce.number().positive().max(MAX_RADIUS_KM).default(11),
});

const category = z.enum(['fruits', 'vegetables', 'dairy', 'grains', 'snacks', 'beverages', 'frozen', 'other']);

const createSchema = z
  .object({
    title: z.string().trim().min(2, 'Say what the food is.').max(80, 'Keep the title under 80 characters.'),
    description: z.string().trim().max(500, 'Keep the description under 500 characters.').optional(),
    category,
    quantity: z.number().int('Use a whole number.').min(1, 'How much is there?').max(10_000),
    unit: z.string().trim().min(1).max(20),
    kind: z.enum(['sale', 'donation']),
    price: z.number().min(0, 'Price cannot be negative.'),
    originalPrice: z.number().positive().optional(),
    location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
    area: z.string().trim().min(2, 'Name the area people will collect from.').max(60),
    fulfilment: z.enum(['pickup', 'delivery', 'both']),
    availableUntil: z.string().trim(),
    imageUrl: z.string().trim().url('That photo link is not valid.').optional(),
  })
  .strict();

/** Why this account cannot list yet, in words the business can act on. */
function cannotListReason(user: StoredUser): string | null {
  if (user.accountType !== 'business') return 'Only food businesses can list food.';
  switch (user.verificationStatus) {
    case 'verified':
      return null;
    case 'pending':
      return 'Your business is still being verified. You can list food once it is approved.';
    case 'rejected':
      return `Your verification was not approved${user.verificationNote ? `: ${user.verificationNote}` : '.'} Update your details and submit again.`;
    default:
      return 'Verify your business first: add your 14-digit FSSAI licence number in your profile.';
  }
}

export function listingsRoutes(repos: Repositories): Router {
  const router = Router();
  router.use(requireAuth(repos));

  router.get('/', async (req, res, next) => {
    try {
      const { lat, lng, radiusKm } = nearbySchema.parse(req.query);
      res.json(await repos.listings.nearby({ lat, lng }, radiusKm, new Date().toISOString()));
    } catch (err) {
      next(err);
    }
  });

  // Declared before /:id so "mine" is never read as an id.
  router.get('/mine', async (req, res, next) => {
    try {
      res.json(await repos.listings.listByOwner(currentUser(req).id));
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const listing = await repos.listings.findById(req.params.id);
      if (!listing) throw ApiError.notFound('That listing is no longer available.');
      res.json(listing);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const me = currentUser(req);
      const reason = cannotListReason(me);
      if (reason) throw ApiError.forbidden(reason);

      const input = createSchema.parse(req.body);
      assertNotDataUri(input.imageUrl);

      const until = Date.parse(input.availableUntil);
      if (!Number.isFinite(until)) throw ApiError.badRequest('Pick when it must be collected by.', 'availableUntil');
      if (until <= Date.now()) throw ApiError.badRequest('The collection time has already passed.', 'availableUntil');
      if (until > Date.now() + MAX_LISTING_HOURS * 3_600_000) {
        throw ApiError.badRequest(`Surplus food can be listed for up to ${MAX_LISTING_HOURS} hours.`, 'availableUntil');
      }
      if (input.kind === 'donation' && input.price !== 0) {
        throw ApiError.badRequest('A donation is free: set the price to 0.', 'price');
      }
      if (input.kind === 'sale' && input.price <= 0) {
        throw ApiError.badRequest('A sale needs a price above zero.', 'price');
      }
      if (input.originalPrice !== undefined && input.originalPrice < input.price) {
        throw ApiError.badRequest('The usual price cannot be lower than the sale price.', 'originalPrice');
      }

      const listing = await repos.listings.create(
        { id: me.id, name: me.businessName || me.name, accountType: me.accountType },
        { ...input, availableUntil: new Date(until).toISOString() }
      );
      res.status(201).json(listing);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      // Scoped in the repository: someone else's id finds nothing, so a
      // stranger gets the same 404 as a listing that does not exist.
      const removed = await repos.listings.removeForOwner(currentUser(req).id, req.params.id);
      if (!removed) throw ApiError.notFound('That listing is no longer available.');
      res.json({ id: removed.id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
