import { describe, expect, it } from 'vitest';
import { isGstin, isOpenNow, todaysHours, type Hours } from './business';

const open = { closed: false as const, open: '10:00', close: '22:30' };
const HOURS: Hours = { mon: open, tue: open, wed: open, thu: open, fri: open, sat: { closed: false, open: '18:00', close: '02:00' }, sun: { closed: true } };
// India is UTC+5:30: 2026-11-28 is a Saturday.
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);

describe('open now (India time)', () => {
  it('inside and outside the day\'s hours', () => {
    expect(isOpenNow(HOURS, ist('2026-11-27', '10:00'))).toBe(true); // Friday
    expect(isOpenNow(HOURS, ist('2026-11-27', '22:30'))).toBe(false);
    expect(isOpenNow(HOURS, ist('2026-11-27', '09:59'))).toBe(false);
  });

  it('past midnight: Saturday 18:00–02:00 is still open at 01:00 on Sunday, closed at 02:00', () => {
    expect(isOpenNow(HOURS, ist('2026-11-28', '23:00'))).toBe(true);
    expect(isOpenNow(HOURS, ist('2026-11-29', '01:00'))).toBe(true);
    expect(isOpenNow(HOURS, ist('2026-11-29', '02:00'))).toBe(false);
    expect(isOpenNow(HOURS, ist('2026-11-29', '12:00'))).toBe(false); // Sunday closed
  });

  it("today's hours follow India's date, not the phone's time zone", () => {
    // 20:00 UTC on Saturday is already 01:30 on Sunday in India.
    expect(todaysHours(HOURS, new Date('2026-11-28T20:00:00Z'))).toEqual({ closed: true });
  });
});

describe('GSTIN', () => {
  it('checks the check character like the server', () => {
    expect(isGstin('27AAPFU0939F1ZV')).toBe(true);
    expect(isGstin('27AAPFU0939F1ZW')).toBe(false);
  });
});
