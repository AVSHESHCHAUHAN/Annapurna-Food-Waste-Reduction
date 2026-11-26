import { Router } from 'express';
import { CO2_KG_PER_KG_FOOD, KG_PER_MEAL } from '../config/impact.js';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';

const IST_MS = 330 * 60_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** "YYYY-MM" for this month and the 5 before it, in India's calendar, oldest first. */
export function lastSixMonths(now: Date): string[] {
  const local = new Date(now.getTime() + IST_MS);
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - (5 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

/** Midnight on the 1st of a month in India, as an ISO instant. */
export const monthStartIso = (month: string) => new Date(Date.parse(`${month}-01T00:00:00Z`) - IST_MS).toISOString();

/**
 *   GET /impact      public: platform totals (browsers may keep them 1 minute), nothing personal
 *   GET /impact/me   signed in: this person's own pickups (either side)
 * Counted only for pickups that happened (handover code confirmed).
 */
export function impactRoutes(repos: Repositories, deps: { now: () => Date }): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const months = lastSixMonths(deps.now());
      const t = await repos.stats.impact(months.map((month) => ({ month, fromIso: monthStartIso(month) })));
      res.set('Cache-Control', 'public, max-age=60');
      res.json({
        kgSaved: round1(t.kg),
        mealsServed: t.servings,
        co2AvoidedKg: round1(t.kg * CO2_KG_PER_KG_FOOD),
        pickups: t.pickups,
        verifiedDonors: t.verifiedDonors,
        verifiedNgos: t.verifiedNgos,
        byMonth: t.byMonth.map((m) => ({ month: m.month, kg: round1(m.kg) })),
        formula: { kgPerMeal: KG_PER_MEAL, co2KgPerKgFood: CO2_KG_PER_KG_FOOD },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth(repos, deps.now), async (req, res, next) => {
    try {
      const months = lastSixMonths(deps.now());
      const p = await repos.stats.personalImpact(currentUser(req).id, monthStartIso(months[5]!));
      res.set('Cache-Control', 'no-store');
      res.json({
        kgThisMonth: round1(p.kgSince),
        kgSaved: round1(p.kgEver),
        mealsServed: p.servingsEver,
        co2AvoidedKg: round1(p.kgEver * CO2_KG_PER_KG_FOOD),
        pickups: p.pickupsEver,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
