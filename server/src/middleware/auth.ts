import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/errors.js';
import { verifyAccessToken } from '../services/sessions.js';
import type { Repositories } from '../db/repositories.js';
import type { StoredUser } from '../types/index.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `requireAuth`. Present on every protected route. */
      user?: StoredUser;
      /** The signed-in device, from the access token. */
      sessionId?: string;
    }
  }
}

/**
 * Rejects anything without a valid access token, and loads the account.
 *
 * The account is re-read on every request rather than trusted from the
 * token: a deleted account stops working at once, and so does every token
 * issued before "log out everywhere" or a password reset (`tokenVersion`).
 */
export function requireAuth(repos: Repositories, now: () => Date = () => new Date()) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const header = req.headers.authorization;
      if (!header?.startsWith('Bearer ')) throw ApiError.unauthorized();

      const claims = verifyAccessToken(header.slice(7).trim(), now());
      const user = await repos.users.findById(claims.userId);
      if (!user || !user.emailVerified || user.tokenVersion !== claims.version) throw ApiError.unauthorized();

      req.user = user;
      req.sessionId = claims.sessionId;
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
