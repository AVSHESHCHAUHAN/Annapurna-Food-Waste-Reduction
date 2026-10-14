import { Router } from 'express';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { visibleClaim } from '../services/visibility.js';
import type { Repositories } from '../db/repositories.js';

/**
 * Claims (orders), read side only for now:
 *   GET /claims   — both sides: what I requested, and requests on my listings
 *
 * Creating, accepting, cancelling and collecting arrive with the ordering
 * milestone. Every claim leaves through visibleClaim(), so contact details
 * and the pickup code are only ever shown to the right person at the right
 * time.
 */
export function claimsRoutes(repos: Repositories): Router {
  const router = Router();
  router.use(requireAuth(repos));

  router.get('/', async (req, res, next) => {
    try {
      const me = currentUser(req);
      const claims = await repos.claims.listFor(me.id);
      res.json(claims.map((c) => visibleClaim(c, me.id)));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
