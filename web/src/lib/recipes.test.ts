import { describe, expect, it } from 'vitest';
import { bySoonest, daysLeft, indianToday } from './recipes';

describe('recipe helpers', () => {
  it("counts India's calendar day", () => {
    expect(indianToday(new Date('2026-12-01T18:29:00Z'))).toBe('2026-12-01');
    expect(indianToday(new Date('2026-12-01T18:30:00Z'))).toBe('2026-12-02');
  });
  it('days left: today 0, tomorrow 1, passed negative', () => {
    expect(daysLeft('2026-12-01', '2026-12-01')).toBe(0);
    expect(daysLeft('2026-12-02', '2026-12-01')).toBe(1);
    expect(daysLeft('2026-11-29', '2026-12-01')).toBe(-2);
  });
  it('soonest first, undated last', () => {
    expect(bySoonest([{ n: 'a' }, { n: 'b', useBy: '2026-12-05' }, { n: 'c', useBy: '2026-12-02' }]).map((x) => x.n)).toEqual(['c', 'b', 'a']);
  });
});
