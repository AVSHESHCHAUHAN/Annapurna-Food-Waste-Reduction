import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { storeDocument, submitVerification, type VerificationDeps } from '../services/verification.js';
import { publicUser } from '../utils/accounts.js';

/**
 *   POST /verification/document   { document: data URI }  -> 201 { key, type }
 *   POST /verification            { fssaiNumber | registrationId (+ registrationKind), documentKey } -> the account, now "pending"
 *
 * The 6 MB body limit for the document route is set in app.ts.
 */
const documentSchema = z.object({ document: z.string().min(16).max(4_500_000) });
const submitSchema = z.object({
  fssaiNumber: z.string().trim().max(30).optional(),
  registrationId: z.string().trim().max(60).optional(),
  registrationKind: z.string().trim().max(20).optional(),
  documentKey: z.string().trim().min(1).max(200),
});

export function verificationRoutes(repos: Repositories, deps: VerificationDeps): Router {
  const router = Router();
  router.use(requireAuth(repos, deps.now));

  // Each upload costs storage: limited per account, not per IP.
  const uploads = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => currentUser(req).id,
    message: { message: 'Too many uploads this hour. Try again later.' },
  });

  router.post('/document', uploads, async (req, res, next) => {
    try {
      const { document } = documentSchema.parse(req.body);
      res.status(201).json(await storeDocument(deps, currentUser(req), document));
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const input = submitSchema.parse(req.body);
      res.json(publicUser(await submitVerification(deps, currentUser(req), input)));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
