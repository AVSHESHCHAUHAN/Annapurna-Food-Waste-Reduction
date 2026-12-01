import { describe, expect, it } from 'vitest';
import type { Claim } from '../../services/api/market';
import { needsAction } from './OrdersPage';

const claim = (over: Partial<Claim>) => ({ id: 'c', status: 'reserved', ...over }) as Claim;

describe('what stays at the top of Pickups', () => {
  it('waiting pickups, and picked-up ones the collector has not rated yet', () => {
    expect(needsAction(claim({}), false)).toBe(true);
    expect(needsAction(claim({}), true)).toBe(true);
    expect(needsAction(claim({ status: 'collected' }), false)).toBe(true);
    expect(needsAction(claim({ status: 'collected', review: { stars: 4, at: '' } }), false)).toBe(false);
    expect(needsAction(claim({ status: 'collected' }), true)).toBe(false);
    expect(needsAction(claim({ status: 'cancelled' }), false)).toBe(false);
    expect(needsAction(claim({ status: 'refused' }), false)).toBe(false);
  });
});
