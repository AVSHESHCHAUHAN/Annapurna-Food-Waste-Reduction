import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, currentUser } from '../middleware/auth.js';
import { askModel } from '../services/ai/openai.js';
import type { Repositories } from '../db/repositories.js';

/**
 * POST /ai/ask — the one AI route.
 *
 * The app sends the question and a trimmed inventory (name, category, expiry
 * only — no prices, no notes, no photos, no account details) and gets back
 * `{ text }`, which is the `AIReply` shape it already renders.
 *
 * Every request is charged to us, so this is rate limited per account rather
 * than per IP: a whole hostel on one wifi should not share a budget, and one
 * account should not be able to run up a bill from twenty devices.
 */

const askSchema = z.object({
  question: z.string().trim().min(1, 'Ask something.').max(500, 'That is a bit long — try shorter.'),
  inventory: z
    .array(
      z.object({
        name: z.string(),
        category: z.string(),
        expiryDate: z.string(),
      })
    )
    // A kitchen with 200 items would make one request cost more than the
    // answer is worth. The app sends active items only; this is the backstop.
    .max(120)
    .default([]),
});

export function aiRoutes(repos: Repositories): Router {
  const router = Router();
  router.use(requireAuth(repos));

  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    // Per account, not per IP — see the note above.
    keyGenerator: (req) => currentUser(req).id,
    message: {
      message: 'You have asked a lot of questions this hour. Try again shortly.',
    },
  });

  router.post('/ask', limiter, async (req, res, next) => {
    try {
      const { question, inventory } = askSchema.parse(req.body);
      const text = await askModel(question, inventory);

      // `AIReply` also allows `recipes` and `items`. Recipe matching stays on
      // the device — it is deterministic and instant there, and sending the
      // inventory over the network to get the same answer back would be
      // slower and less private for no gain.
      res.json({ text });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
