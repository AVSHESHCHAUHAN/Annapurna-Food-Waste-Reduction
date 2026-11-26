import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDemoImpact } from '../services/api/impact';
import { DEMO_MARKET_STORE } from '../services/api/demoMarket';
import { indianMonth, lastSixMonths, monthLabel } from './impact';

describe('impact months', () => {
  it("are India's: just after midnight on the 1st is already the new month", () => {
    expect(indianMonth('2026-10-31T18:29:59.000Z')).toBe('2026-10');
    expect(indianMonth('2026-10-31T18:30:00.000Z')).toBe('2026-11');
    expect(lastSixMonths(new Date('2026-10-31T19:00:00.000Z'))).toEqual(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    expect(lastSixMonths(new Date('2026-02-10T00:00:00.000Z')).slice(0, 2)).toEqual(['2025-09', '2025-10']);
    expect(monthLabel('2026-11', 'en')).toBe('Nov');
  });
});

describe('test-mode impact', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds up only the pickups completed in this tab, and each person sees only their own', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    const claim = (id: string, claimantId: string, quantity: number, status: string, collectedAt?: string) => [id, { id, claimantId, ownerId: 'biz', quantity, status, collectedAt }];
    data.set(
      DEMO_MARKET_STORE,
      JSON.stringify({
        listings: [['l1', { ownerId: 'biz' }], ['l2', { ownerId: 'biz' }], ['l3', { ownerId: 'other' }]],
        claims: [claim('a', 'me', 5, 'collected', '2026-11-20T10:00:00.000Z'), claim('b', 'you', 10, 'collected', '2026-10-05T10:00:00.000Z'), claim('c', 'me', 7, 'reserved')],
      })
    );
    const now = () => new Date('2026-11-26T10:00:00.000Z');
    const p = await createDemoImpact(now).platform();
    expect(p).toMatchObject({ kgSaved: 6, mealsServed: 15, co2AvoidedKg: 15, pickups: 2, verifiedDonors: 2 });
    expect(p.byMonth.slice(-2)).toEqual([{ month: '2026-10', kg: 4 }, { month: '2026-11', kg: 2 }]);
    const me = await createDemoImpact(now, () => ({ id: 'me' }) as never).mine();
    expect(me).toEqual({ kgThisMonth: 2, kgSaved: 2, mealsServed: 5, co2AvoidedKg: 5, pickups: 1 });
    expect((await createDemoImpact(now, () => undefined).mine()).pickups).toBe(0);
  });
});
