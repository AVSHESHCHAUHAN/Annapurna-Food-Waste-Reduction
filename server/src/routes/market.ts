import { Router } from 'express';
import { z } from 'zod';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { cancelClaim, claimListing, collect, forOwner, postHomeDonation, postListing, RADII, withdrawListing, type MarketDeps } from '../services/market.js';
import { refuseClaim, reviewClaim } from '../services/quality.js';
import { ApiError } from '../utils/errors.js';
import { haversineKm } from '../utils/geo.js';

/**
 *   GET  /listings?lat&lng&radiusKm     nearby, nearest first (3/5/8/11/14 km)
 *   GET  /listings/mine                 a business's own listings
 *   GET  /listings/:id?lat&lng          one listing (+ distance)
 *   POST /listings                      post food (verified business; sale needs FSSAI)
 *   POST /listings/:id/cancel           take it down
 *   POST /claims                        { listingId, quantity }
 *   GET  /claims/mine | /claims/incoming
 *   POST /claims/:id/collect            { code } — the business confirms handover
 *   POST /claims/:id/cancel             the claimant cancels; stock goes back
 */
const point = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });
const iso = z.string().datetime({ offset: true });

const listingBody = z.object({
  kind: z.enum(['donation', 'sale']),
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(300).optional(),
  foodType: z.enum(['veg', 'egg', 'nonveg']),
  allergens: z.unknown(),
  temperature: z.enum(['hot', 'chilled', 'room']),
  packed: z.boolean(),
  quantity: z.number().int().min(1).max(1000),
  // Checked in postListing against config/units.ts.
  unit: z.string().max(10).optional(),
  portionSize: z.number().positive().max(100_000).optional(),
  price: z.number().int().min(0).max(100_000),
  originalPrice: z.number().int().min(1).max(100_000).optional(),
  cookedAt: iso,
  availableUntil: iso,
  pickupUntil: iso,
  area: z.string().trim().min(3).max(80),
  address: z.string().trim().min(5).max(200),
  // India only (a generous box around the mainland and islands): also catches latitude and
  // longitude swapped, which would otherwise put the food in the sea, silently.
  location: z.object({ lat: z.number().min(6).max(37.5), lng: z.number().min(68).max(97.5) }, { invalid_type_error: 'Set the pickup point.' }),
  photos: z.unknown(),
  // A list, checked item by item in postListing (no z.array: zod advisory).
  tags: z.unknown(),
  offer: z.enum(['bogo', 'combo']).optional(),
  offerNote: z.string().trim().max(60).optional(),
});

const homeDonationBody = z.object({
  itemKind: z.enum(['packaged', 'grocery']),
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(300).optional(),
  foodType: z.enum(['veg', 'egg', 'nonveg']),
  quantity: z.number().int().min(1).max(100),
  weightKg: z.number().min(0.1).max(100),
  bestBefore: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter the date printed on the pack.'),
  pickupUntil: iso,
  sealed: z.boolean(),
  area: z.string().trim().min(3).max(80),
  address: z.string().trim().min(5).max(200),
  location: z.object({ lat: z.number().min(6).max(37.5), lng: z.number().min(68).max(97.5) }, { invalid_type_error: 'Set the pickup point.' }),
  photos: z.unknown(),
});

/**
 * Before a reservation, nobody but the owner learns the exact pickup point:
 * the address is never sent (it lives on the claim), the map point is
 * rounded to about 1 km and the distance to 100 m. The exact point reaches
 * a claimant with the claim (pickupLocation), for directions.
 */
export function forViewer<T extends { ownerId: string; location: { lat: number; lng: number }; distanceKm?: number }>(listing: T, viewerId: string): T {
  if (listing.ownerId === viewerId) return listing;
  const round = (n: number, step: number) => Math.round(n / step) * step;
  return {
    ...listing,
    location: { lat: Number(round(listing.location.lat, 0.01).toFixed(2)), lng: Number(round(listing.location.lng, 0.01).toFixed(2)) },
    ...(typeof listing.distanceKm === 'number' ? { distanceKm: Number(round(listing.distanceKm, 0.1).toFixed(1)) } : {}),
  };
}

export function listingRoutes(repos: Repositories, deps: MarketDeps): Router {
  const router = Router();
  router.use(requireAuth(repos, deps.now));

  router.get('/', async (req, res, next) => {
    try {
      const viewer = point.parse(req.query);
      const radiusKm = z.coerce.number().parse(req.query.radiusKm ?? 8);
      if (!RADII.includes(radiusKm as (typeof RADII)[number])) throw ApiError.badRequest('Choose 3, 5, 8, 11 or 14 km.', 'radiusKm');
      const me = currentUser(req).id;
      res.json({ items: (await repos.listings.nearby(viewer, radiusKm, deps.now().toISOString(), 100)).map((l) => forViewer(l, me)) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/mine', async (req, res, next) => {
    try {
      res.json({ items: await repos.listings.listByOwner(currentUser(req).id) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const listing = await repos.listings.findById(req.params.id);
      if (!listing) throw ApiError.notFound('That food is no longer listed.');
      const viewer = point.safeParse(req.query);
      // A business's rating travels with its food; a household is not rated.
      const ownerRating = listing.ownerType === 'business' ? await repos.claims.ratingFor(listing.ownerId) : undefined;
      res.json({ ...forViewer({ ...listing, distanceKm: viewer.success ? haversineKm(viewer.data, listing.location) : undefined }, currentUser(req).id), ...(ownerRating ? { ownerRating } : {}) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = listingBody.parse(req.body);
      const listing = await postListing(deps, currentUser(req), input);
      res.status(201).json(listing);
      deps.onPosted?.(listing);
    } catch (err) {
      next(err);
    }
  });

  // A household's donation of sealed packaged food or groceries (never cooked, never for sale).
  router.post('/home', async (req, res, next) => {
    try {
      const input = homeDonationBody.parse(req.body);
      const listing = await postHomeDonation(deps, currentUser(req), input);
      res.status(201).json(listing);
      deps.onPosted?.(listing);
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/cancel', async (req, res, next) => {
    try {
      const removed = await withdrawListing(deps, currentUser(req).id, req.params.id);
      if (!removed) throw ApiError.notFound('That listing is not yours or is gone.');
      res.json({ ...removed, status: 'cancelled' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function claimRoutes(repos: Repositories, deps: MarketDeps): Router {
  const router = Router();
  router.use(requireAuth(repos, deps.now));

  router.post('/', async (req, res, next) => {
    try {
      const input = z.object({ listingId: z.string().trim().min(1).max(64), quantity: z.number().int().min(1).max(1000) }).parse(req.body);
      res.status(201).json(await claimListing(deps, currentUser(req), input.listingId, input.quantity));
    } catch (err) {
      next(err);
    }
  });

  // Rule 6: listFor is scoped to the signed-in person inside the repository.
  router.get('/mine', async (req, res, next) => {
    try {
      const me = currentUser(req).id;
      res.json({ items: (await repos.claims.listFor(me)).filter((c) => c.claimantId === me) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/incoming', async (req, res, next) => {
    try {
      const me = currentUser(req).id;
      res.json({ items: (await repos.claims.listFor(me)).filter((c) => c.ownerId === me).map(forOwner) });
    } catch (err) {
      next(err);
    }
  });

  // One pickup, either side. Rule 6: findFor is scoped to the signed-in person
  // inside the repository, so a guessed id is a 404, never someone else's order.
  // The business never sees the claimant's code (forOwner).
  router.get('/:id', async (req, res, next) => {
    try {
      const me = currentUser(req).id;
      const claim = await repos.claims.findFor(me, req.params.id);
      if (!claim) throw ApiError.notFound('That pickup was not found.');
      res.set('Cache-Control', 'no-store').json(claim.claimantId === me ? claim : forOwner(claim));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/collect', async (req, res, next) => {
    try {
      const { code } = z.object({ code: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit code.') }).parse(req.body);
      res.json(forOwner(await collect(deps, currentUser(req), req.params.id, code)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/cancel', async (req, res, next) => {
    try {
      res.json(await cancelClaim(deps, currentUser(req), req.params.id));
    } catch (err) {
      next(err);
    }
  });

  // The claimant refuses the food at the counter, with a reason.
  router.post('/:id/refuse', async (req, res, next) => {
    try {
      res.json(await refuseClaim(deps, currentUser(req), req.params.id, req.body));
    } catch (err) {
      next(err);
    }
  });

  // The claimant rates a collected pickup, once.
  router.post('/:id/review', async (req, res, next) => {
    try {
      res.json(await reviewClaim(deps, currentUser(req), req.params.id, req.body));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
