import { ENV } from '../../config/env';
import { CO2_KG_PER_KG_FOOD, indianMonth, lastSixMonths, round1 } from '../../lib/impact';
import { kgForPortions } from '../../lib/units';
import { currentSession, requireToken } from './currentSession';
import { DEMO_MARKET_STORE } from './demoMarket';
import { demoStore } from './demoStore';
import { request } from './http';
import type { Claim, Listing } from './market';

/** The platform's impact: every completed pickup, nothing personal. */
export type Impact = {
  kgSaved: number;
  mealsServed: number;
  co2AvoidedKg: number;
  pickups: number;
  verifiedDonors: number;
  verifiedNgos: number;
  /** The last 6 months (India's calendar), oldest first. */
  byMonth: { month: string; kg: number }[];
};

/** One person's own completed pickups, either side of the handover. */
export type MyImpact = { kgThisMonth: number; kgSaved: number; mealsServed: number; co2AvoidedKg: number; pickups: number };

export type ImpactApi = {
  platform(): Promise<Impact>;
  mine(): Promise<MyImpact>;
};

const realImpact: ImpactApi = {
  platform: () => request<Impact>('/v1/impact', { method: 'GET' }),
  mine: async () => request<MyImpact>('/v1/impact/me', { method: 'GET', token: await requireToken() }),
};

/**
 * Test mode: the same sums over the pickups completed in this tab's test
 * marketplace, so the numbers move when someone practises a handover.
 */
export function createDemoImpact(now = () => new Date(), me = () => currentSession.session?.user): ImpactApi {
  const store = () => demoStore.load<{ listings: [string, Listing][]; claims: [string, Claim][] }>(DEMO_MARKET_STORE);
  const collected = () => (store()?.claims ?? []).map(([, c]) => c).filter((c) => c.status === 'collected' && c.collectedAt);
  const kg = (claims: Claim[]) => claims.reduce((n, c) => n + kgForPortions(c.unit, c.portionSize, c.quantity), 0);
  return {
    async platform() {
      const done = collected();
      const total = kg(done);
      return {
        kgSaved: round1(total),
        mealsServed: done.reduce((n, c) => n + c.quantity, 0),
        co2AvoidedKg: round1(total * CO2_KG_PER_KG_FOOD),
        pickups: done.length,
        verifiedDonors: new Set((store()?.listings ?? []).map(([, l]) => l.ownerId)).size,
        verifiedNgos: 0,
        byMonth: lastSixMonths(now()).map((month) => ({ month, kg: round1(kg(done.filter((c) => indianMonth(c.collectedAt as string) === month))) })),
      };
    },
    async mine() {
      const id = me()?.id;
      const mine = collected().filter((c) => id && (c.claimantId === id || c.ownerId === id));
      const thisMonth = lastSixMonths(now())[5];
      const total = kg(mine);
      return {
        kgThisMonth: round1(kg(mine.filter((c) => indianMonth(c.collectedAt as string) === thisMonth))),
        kgSaved: round1(total),
        mealsServed: mine.reduce((n, c) => n + c.quantity, 0),
        co2AvoidedKg: round1(total * CO2_KG_PER_KG_FOOD),
        pickups: mine.length,
      };
    },
  };
}

/** Rule 2: screens call this, never fetch. */
export const impactApi: ImpactApi = ENV.DEMO_MODE ? createDemoImpact() : realImpact;
