import { Router } from 'express';
import { z } from 'zod';
import type { Repositories } from '../db/repositories.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { decide, listPending, readDocument, type VerificationDeps } from '../services/verification.js';
import { publicUser } from '../utils/accounts.js';
import { lastSevenIndianDays, startOfIndianDay } from '../services/adminStats.js';

/**
 * Admin only (`review_accounts`; admins are made with `npm run admin:grant`).
 * The one place reads are not scoped to the signed-in user (CLAUDE.md rule
 * 6): reviewing other people's applications is the whole job.
 *
 *   GET  /admin/overview                      counts only: accounts, queue, live food, pickups
 *   GET  /admin/verifications                 pending, oldest first
 *   GET  /admin/verifications/:id/document    the uploaded file
 *   POST /admin/verifications/:id/approve
 *   POST /admin/verifications/:id/reject      { reason }
 */
const rejectSchema = z.object({
  reason: z.string().trim().min(5, 'Say why, so they can fix it.').max(500, 'Keep the reason under 500 characters.'),
});

export { startOfIndianDay } from '../services/adminStats.js';

const FILE_NAME = { 'application/pdf': 'document.pdf', 'image/jpeg': 'document.jpg', 'image/png': 'document.png' } as const;

export function adminRoutes(repos: Repositories, deps: VerificationDeps): Router {
  const router = Router();
  router.use(requireAuth(repos, deps.now), requirePermission('review_accounts'));

  router.get('/overview', async (_req, res, next) => {
    try {
      const now = deps.now();
      const weekStart = new Date(Date.parse(startOfIndianDay(now)) - 6 * 86_400_000).toISOString();
      const [overview, recent] = await Promise.all([repos.stats.overview(now.toISOString(), startOfIndianDay(now)), repos.stats.recent(weekStart)]);
      res.json({ ...overview, week: lastSevenIndianDays(recent.signups, recent.pickups, now) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/verifications', async (_req, res, next) => {
    try {
      res.json({ items: await listPending(deps) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/verifications/:id/document', async (req, res, next) => {
    try {
      const document = await readDocument(deps, req.params.id);
      res.set({
        'Content-Type': document.contentType,
        // Downloaded, never rendered on our server's own address.
        'Content-Disposition': `attachment; filename="${FILE_NAME[document.contentType] ?? 'document'}"`,
        'Cache-Control': 'no-store',
      });
      res.send(document.data);
    } catch (err) {
      next(err);
    }
  });

  router.post('/verifications/:id/approve', async (req, res, next) => {
    try {
      res.json(publicUser(await decide(deps, req.params.id, { approve: true })));
    } catch (err) {
      next(err);
    }
  });

  router.post('/verifications/:id/reject', async (req, res, next) => {
    try {
      const { reason } = rejectSchema.parse(req.body);
      res.json(publicUser(await decide(deps, req.params.id, { approve: false, reason })));
    } catch (err) {
      next(err);
    }
  });

  return router;
}
