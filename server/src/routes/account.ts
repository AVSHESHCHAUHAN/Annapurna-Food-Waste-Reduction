import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { deleteAccount, type DeletionDeps } from '../services/accountDeletion.js';
import { clearRefreshCookie } from '../services/sessions.js';

const deleteBody = z.object({ password: z.string().min(1).max(200) });

/**
 *   POST /account/delete   { password }   erases the signed-in account (204)
 */
export function accountRoutes(repos: Repositories, deps: DeletionDeps, options: { attemptLimit?: number } = {}): Router {
  const router = Router();
  // The password is checked again here: a few tries, then wait.
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: options.attemptLimit ?? 10, standardHeaders: true, legacyHeaders: false });
  router.post('/delete', limiter, requireAuth(repos, deps.now), async (req, res, next) => {
    try {
      const { password } = deleteBody.parse(req.body);
      await deleteAccount(deps, currentUser(req), password);
      clearRefreshCookie(res);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });
  return router;
}
