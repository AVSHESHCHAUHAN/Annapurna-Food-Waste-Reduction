import { describe, expect, it } from 'vitest';
import type { Claim } from '../../services/api/market';
import { lastSevenDays } from './DashboardPage';

const now = new Date(2026, 10, 25, 15, 0); // 25 Nov, 3 pm local
const at = (daysAgo: number, hour = 12) => new Date(2026, 10, 25 - daysAgo, hour, 0).toISOString();
const claim = (over: Partial<Claim>) => ({ status: 'collected', quantity: 2, collectedAt: at(0), ...over }) as Claim;

describe('business week chart', () => {
  it('servings picked up per day for the last 7 days, today last; nothing older, nothing not collected', () => {
    const days = lastSevenDays(
      [
        claim({ quantity: 3, collectedAt: at(0, 9) }),
        claim({ quantity: 2, collectedAt: at(0, 14) }),
        claim({ quantity: 4, collectedAt: at(6, 1) }),
        claim({ quantity: 9, collectedAt: at(7) }), // 8 days ago counting today: out
        claim({ quantity: 5, status: 'reserved', collectedAt: undefined }),
        claim({ quantity: 5, status: 'cancelled', collectedAt: at(1) }),
      ],
      now,
    );
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.servings)).toEqual([4, 0, 0, 0, 0, 0, 5]);
    expect(days[6]?.day.getDate()).toBe(25);
    expect(days[0]?.day.getDate()).toBe(19);
  });
});
