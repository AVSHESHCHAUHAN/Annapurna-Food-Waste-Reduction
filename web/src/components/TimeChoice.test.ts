import { describe, expect, it } from 'vitest';
import { fromParts, roundTime, toParts } from './TimeChoice';

describe('12-hour time picking', () => {
  const now = new Date(2026, 11, 1, 18, 7).getTime(); // 1 Dec, 6:07 pm local

  it('reads a time as day / hour / minutes / AM-PM and back', () => {
    const at = new Date(2026, 11, 2, 0, 25).getTime(); // tomorrow 12:25 am
    expect(toParts(at, now)).toEqual({ day: 1, hour: 12, minute: 25, pm: false });
    expect(fromParts(toParts(at, now), now)).toBe(at);
    const noon = new Date(2026, 11, 1, 12, 0).getTime();
    expect(toParts(noon, now)).toEqual({ day: 0, hour: 12, minute: 0, pm: true });
    expect(fromParts({ day: -1, hour: 11, minute: 30, pm: true }, now)).toBe(new Date(2026, 10, 30, 23, 30).getTime());
  });

  it('quick times land on 5-minute marks', () => {
    expect(new Date(roundTime(now)).getMinutes()).toBe(10);
    expect(new Date(roundTime(now, 'down')).getMinutes()).toBe(5);
  });
});
