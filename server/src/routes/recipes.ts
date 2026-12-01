import { Router } from 'express';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { getRecipes, recipeStatus, type RecipeDeps } from '../services/recipes/index.js';

/**
 * GET  /v1/recipes/status → { enabled, limit, remaining } for today
 * POST /v1/recipes        → { recipes, warnings, remaining }
 * Permission, limits and the model call are all in services/recipes.
 */
export function recipeRoutes(repos: Repositories, deps: RecipeDeps): Router {
  const router = Router();
  router.use(requireAuth(repos));

  router.get('/status', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store').json(await recipeStatus(deps, currentUser(req)));
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store').json(await getRecipes(deps, currentUser(req), req.body));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
