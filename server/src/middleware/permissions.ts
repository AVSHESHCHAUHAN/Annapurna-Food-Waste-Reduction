import type { NextFunction, Request, Response } from 'express';
import { check, type Action, type Denial } from '../config/permissions.js';
import { ApiError } from '../utils/errors.js';

/**
 * English fallbacks only: the app shows its own translated text for each
 * `code` (CLAUDE.md rule 13), these are for logs and API callers.
 */
const MESSAGES: Record<Denial, string> = {
  not_signed_in: 'Please sign in again.',
  wrong_role: "Your account type can't do this.",
  not_verified: 'Your account is waiting for verification.',
  no_fssai: 'Add your FSSAI licence number to sell food.',
  not_admin: 'Only admins can do this.',
};

/** Mount after `requireAuth`. Refuses with 403 and a machine-readable code. */
export function requirePermission(action: Action) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = check(req.user, action);
    if (result.ok) {
      next();
      return;
    }
    const status = result.reason === 'not_signed_in' ? 401 : 403;
    next(new ApiError(MESSAGES[result.reason], status, undefined, result.reason));
  };
}
