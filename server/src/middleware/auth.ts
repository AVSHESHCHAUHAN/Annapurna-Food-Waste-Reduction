import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/errors.js';
import { verifyToken } from '../services/auth.js';
import type { Repositories } from '../db/repositories.js';
import type { StoredUser } from '../types/index.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `requireAuth`. Present on every protected route. */
      user?: StoredUser;
    }
  }
}

/**
 * Rejects anything without a valid token, and loads the account behind it.
 *
 * The user is re-read on every request rather than trusted from the token
 * body. A token is valid for thirty days; an account deleted or changed
 * yesterday must not keep working because a month-old token still says it
 * exists.
 */
export function requireAuth(repos: Repositories) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.headers.authorization;
      if (!header?.startsWith('Bearer ')) throw ApiError.unauthorized();

      const userId = verifyToken(header.slice(7).trim());
      const user = await repos.users.findById(userId);
      if (!user) throw ApiError.unauthorized();

      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** The signed-in user, for routes mounted behind `requireAuth`. */
export function currentUser(req: Request): StoredUser {
  if (!req.user) {
    // Reaching here means a route was mounted without the middleware — a
    // wiring bug, not something a request can cause.
    throw new Error('currentUser() called on a route that is not behind requireAuth');
  }
  return req.user;
}
