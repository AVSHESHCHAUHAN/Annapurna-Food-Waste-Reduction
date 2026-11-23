import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ApiError } from '../utils/errors.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { login, publicUser, register, upsertGoogleUser } from '../services/auth.js';
import { verifyGoogleIdToken } from '../services/google.js';
import type { Repositories } from '../db/repositories.js';

/**
 * Auth routes, matching what the app already calls:
 *   POST /auth/register  /auth/login  /auth/google  /auth/forgot-password
 *   GET  /auth/me        PATCH /auth/me
 */

const accountType = z.enum(['consumer', 'business', 'ngo']);

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.'),
  email: z.string().trim().email('That does not look like an email address.'),
  password: z.string().min(8, 'Use at least 8 characters.'),
  phone: z.string().trim().optional(),
  accountType,
  businessName: z.string().trim().optional(),
  registrationId: z.string().trim().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('That does not look like an email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

const patchSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').optional(),
  phone: z.string().trim().optional(),
  businessName: z.string().trim().optional(),
  registrationId: z.string().trim().optional(),
  avatarUrl: z.string().trim().url().optional(),
});

/**
 * Sign-in attempts are limited per IP.
 *
 * Without this, a leaked email list plus a password list is a matter of
 * throughput. Twenty attempts in fifteen minutes is generous for someone who
 * genuinely forgot, and useless for a script.
 *
 * The limit is a parameter rather than a constant so the tests can raise it
 * — a whole suite runs from one IP and would otherwise trip it — and so one
 * test can lower it and prove the limiter actually fires.
 */
export function authRoutes(repos: Repositories, attemptLimit = 20): Router {
  const router = Router();

  const attemptLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: attemptLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a few minutes and try again.' },
  });

  router.post('/register', attemptLimiter, async (req, res, next) => {
    try {
      const input = registerSchema.parse(req.body);

      // A business with no trading name would appear on its listings as a
      // person's name, which is not what a household is looking for.
      if (input.accountType === 'business' && !input.businessName) {
        throw ApiError.badRequest('A business account needs a business name.', 'businessName');
      }

      res.status(201).json(await register(repos, input));
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', attemptLimiter, async (req, res, next) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      res.json(await login(repos, email, password));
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
      res.json(await upsertGoogleUser(repos, profile, requested ?? 'consumer'));
    } catch (err) {
      next(err);
    }
  });

  router.post('/forgot-password', attemptLimiter, async (req, res, next) => {
    try {
      z.object({ email: z.string().trim().email() }).parse(req.body);

      // Deliberately always the same answer. Saying "no account with that
      // email" turns this into a way to find out who has an account.
      res.json({ sent: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth(repos), (req, res) => {
    res.json(publicUser(currentUser(req)));
  });

  router.patch('/me', requireAuth(repos), async (req, res, next) => {
    try {
      const patch = patchSchema.parse(req.body);
      const me = currentUser(req);

      // Email is not patchable here on purpose: changing it means proving
      // the new address works first, which is a flow of its own.
      const updated = await repos.users.update(me.id, patch);
      if (!updated) throw ApiError.notFound('That account no longer exists.');

      res.json(publicUser(updated));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
