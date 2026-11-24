import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { isAllowedOrigin } from '../config/origins.js';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import {
  login,
  publicUser,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  startSignUp,
  upsertGoogleUser,
  verifyEmail,
  type AuthDeps,
} from '../services/auth.js';
import type { Mailer } from '../services/email/index.js';
import { verifyGoogleIdToken } from '../services/google.js';
import {
  clearRefreshCookie,
  endAllSessions,
  endSession,
  readRefreshCookie,
  refreshSession,
  setRefreshCookie,
  startSession,
} from '../services/sessions.js';
import { ApiError } from '../utils/errors.js';

/**
 * Accounts and sessions.
 *
 *   POST /auth/register         202 — a code is on its way (whatever the address)
 *   POST /auth/verify-email     code -> signed in
 *   POST /auth/resend-code      202
 *   POST /auth/login            email + password -> signed in (403 email_unverified)
 *   POST /auth/google           Google ID token -> signed in
 *   POST /auth/forgot-password  202
 *   POST /auth/reset-password   code + new password -> signed in, every other device out
 *   POST /auth/refresh          refresh cookie -> new access token (and cookie)
 *   POST /auth/logout           this device
 *   POST /auth/logout-all       every device
 *   GET  /auth/me   PATCH /auth/me
 *
 * "Signed in" means: the body carries a 15-minute access token and the user;
 * the 30-day refresh token is set as an httpOnly cookie (services/sessions.ts).
 */

// 'admin' is deliberately absent: admins are made with `npm run admin:grant`.
const accountType = z.enum(['buyer', 'business', 'ngo']);
const language = z.enum(['en', 'hi']).default('en');
const email = z.string().trim().email('That does not look like an email address.');
const password = z.string().min(8, 'Use at least 8 characters.').max(200, 'That password is too long.');
const code = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from the email.');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(100, 'That name is too long.'),
  email,
  password,
  phone: z.string().trim().max(20).optional(),
  accountType,
  businessName: z.string().trim().max(120).optional(),
  registrationId: z.string().trim().max(60).optional(),
  language,
});

const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password.') });
const verifySchema = z.object({ email, code });
const resetSchema = z.object({ email, code, password });

const patchSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  businessName: z.string().trim().max(120).optional(),
  registrationId: z.string().trim().max(60).optional(),
  avatarUrl: z.string().trim().url().optional(),
});

export type AuthRouteOptions = {
  /** Sign-in attempts per IP per 15 minutes. */
  attemptLimit?: number;
  /** Code emails per address per hour. */
  emailLimit?: number;
  mailer: Mailer;
  now: () => Date;
  /** ADMIN_EMAILS: these become admins the moment they prove their email. */
  adminEmails?: readonly string[];
};

/**
 * The refresh and logout routes act on a cookie the browser sends by itself,
 * so they only accept requests from our own web app's origin. SameSite=Strict
 * already stops other sites; this is the second lock on the same door.
 */
function requireTrustedOrigin(req: Request, _res: Response, next: NextFunction) {
  const origin = req.get('origin');
  if (origin ? isAllowedOrigin(origin) : !env.isProduction) {
    next();
    return;
  }
  next(ApiError.forbidden());
}

export function authRoutes(repos: Repositories, options: AuthRouteOptions): Router {
  const router = Router();
  const deps: AuthDeps = { repos, mailer: options.mailer, now: options.now };
  const auth = requireAuth(repos, options.now);

  /**
   * Per IP. Twenty tries in fifteen minutes is generous for someone who
   * genuinely forgot, and useless for a script. A parameter so the tests can
   * raise it (a whole suite runs from one IP) and lower it to prove it works.
   */
  const attemptLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.attemptLimit ?? 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a few minutes and try again.' },
  });

  /** Per address, whether or not it has an account: stops anyone using the
   *  app to flood somebody's inbox, and reveals nothing. */
  const emailLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: options.emailLimit ?? 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `email:${String(req.body?.email ?? '').trim().toLowerCase()}`,
    message: { message: 'Too many emails to this address. Please wait an hour and try again.' },
  });

  const signIn = async (req: Request, res: Response, user: Parameters<typeof startSession>[1]) => {
    const { body, refreshToken } = await startSession(deps, user, req.get('user-agent'));
    setRefreshCookie(res, refreshToken);
    res.json(body);
  };

  router.post('/register', attemptLimiter, emailLimiter, async (req, res, next) => {
    try {
      const input = registerSchema.parse(req.body);
      // A business with no trading name would appear on its listings as a
      // person's name, which is not what a buyer is looking for.
      if (input.accountType === 'business' && !input.businessName) {
        throw ApiError.badRequest('A business account needs a business name.', 'businessName');
      }
      await startSignUp(deps, input);
      res.status(202).json({ sent: true, email: input.email.toLowerCase() });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify-email', attemptLimiter, async (req, res, next) => {
    try {
      const input = verifySchema.parse(req.body);
      const verified = await verifyEmail(deps, input.email, input.code);
      // An address on ADMIN_EMAILS becomes admin as soon as its owner has
      // proved it, so the first admin needs no server restart.
      const admin =
        !verified.isAdmin && options.adminEmails?.includes(verified.email)
          ? await repos.users.setAdmin(verified.id, true)
          : null;
      await signIn(req, res, admin ?? verified);
    } catch (err) {
      next(err);
    }
  });

  router.post('/resend-code', attemptLimiter, emailLimiter, async (req, res, next) => {
    try {
      const input = z.object({ email }).parse(req.body);
      await resendVerification(deps, input.email);
      res.status(202).json({ sent: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', attemptLimiter, async (req, res, next) => {
    try {
      const input = loginSchema.parse(req.body);
      await signIn(req, res, await login(deps, input.email, input.password));
    } catch (err) {
      next(err);
    }
  });

  router.post('/google', attemptLimiter, async (req, res, next) => {
    try {
      const idToken = z.string().min(1).parse(req.body?.idToken);
      // Verified against Google here, server-side. The app only ever holds
      // the public client ID; it cannot vouch for its own sign-in.
      const profile = await verifyGoogleIdToken(idToken);
      const requested = accountType.optional().parse(req.body?.accountType);
      const lang = language.parse(req.body?.language);
      await signIn(req, res, await upsertGoogleUser(deps, profile, requested ?? 'buyer', lang));
    } catch (err) {
      next(err);
    }
  });

  router.post('/forgot-password', attemptLimiter, emailLimiter, async (req, res, next) => {
    try {
      const input = z.object({ email }).parse(req.body);
      // Deliberately always the same answer. Saying "no account with that
      // email" turns this into a way to find out who has an account.
      await requestPasswordReset(deps, input.email);
      res.status(202).json({ sent: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset-password', attemptLimiter, async (req, res, next) => {
    try {
      const input = resetSchema.parse(req.body);
      await signIn(req, res, await resetPassword(deps, input.email, input.code, input.password));
    } catch (err) {
      next(err);
    }
  });

  router.post('/refresh', requireTrustedOrigin, async (req, res, next) => {
    try {
      const token = readRefreshCookie(req);
      if (!token) throw ApiError.unauthorized();
      const { body, refreshToken } = await refreshSession(deps, token);
      setRefreshCookie(res, refreshToken);
      res.json(body);
    } catch (err) {
      clearRefreshCookie(res);
      next(err);
    }
  });

  router.post('/logout', requireTrustedOrigin, async (req, res, next) => {
    try {
      const token = readRefreshCookie(req);
      if (token) await endSession(deps, token);
      clearRefreshCookie(res);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout-all', auth, async (req, res, next) => {
    try {
      await endAllSessions(deps, currentUser(req).id);
      clearRefreshCookie(res);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', auth, (req, res) => {
    res.json(publicUser(currentUser(req)));
  });

  router.patch('/me', auth, async (req, res, next) => {
    try {
      const patch = patchSchema.parse(req.body);
      const me = currentUser(req);

      // Email is not patchable here on purpose: changing it means proving
      // the new address works first, which is a flow of its own.

      // A checked business or NGO cannot quietly change the name or the
      // registration the admin approved; that needs a new check.
      const checked = me.accountType !== 'buyer' && (me.verificationStatus === 'pending' || me.verificationStatus === 'verified');
      const changes = (field: 'businessName' | 'registrationId') => patch[field] !== undefined && patch[field] !== me[field];
      if (checked && (changes('businessName') || changes('registrationId'))) {
        throw new ApiError('These details were checked and cannot be changed here.', 409, undefined, 'details_locked');
      }
      const updated = await repos.users.update(me.id, patch);
      if (!updated) throw ApiError.notFound('That account no longer exists.');

      res.json(publicUser(updated));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
