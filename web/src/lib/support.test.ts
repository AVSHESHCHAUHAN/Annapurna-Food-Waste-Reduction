import { describe, expect, it } from 'vitest';
import { needsThanks, parseAmount } from './support';

describe('support amounts', () => {
  it('accepts only the offered amounts', () => {
    expect(parseAmount('50')).toBe(50);
    expect(parseAmount('49')).toBeNull();
    expect(parseAmount('-20')).toBeNull();
    expect(parseAmount('1e9')).toBeNull();
    expect(parseAmount(null)).toBeNull();
  });
});

describe('thank-you after a pickup', () => {
  const now = Date.parse('2026-11-24T12:00:00Z');
  const collected = { id: 'c1', status: 'collected', collectedAt: '2026-11-24T11:00:00Z' };
  it('shows once, for a pickup collected in the last day', () => {
    expect(needsThanks(collected, [], now)).toBe(true);
    expect(needsThanks(collected, ['c1'], now)).toBe(false);
  });
  it('not for reserved, cancelled or old pickups', () => {
    expect(needsThanks({ ...collected, status: 'reserved' }, [], now)).toBe(false);
    expect(needsThanks({ ...collected, status: 'cancelled' }, [], now)).toBe(false);
    expect(needsThanks({ ...collected, collectedAt: '2026-11-22T11:00:00Z' }, [], now)).toBe(false);
    expect(needsThanks({ ...collected, collectedAt: undefined }, [], now)).toBe(false);
  });
});
