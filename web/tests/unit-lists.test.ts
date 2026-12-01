import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kgForPortions, PORTION_UNITS, SIZE_LIMITS } from '../src/lib/units';

const server = readFileSync(new URL('../../server/src/config/units.ts', import.meta.url), 'utf8');

describe('units match the server', () => {
  it('PORTION_UNITS', () => {
    const m = server.match(/PORTION_UNITS = \[([^\]]*)\]/);
    expect([...(m?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((x) => x[1])).toEqual([...PORTION_UNITS]);
  });
  it('SIZE_LIMITS', () => {
    for (const [unit, [min, max]] of Object.entries(SIZE_LIMITS)) expect(server).toContain(`${unit}: [${min}, ${max}]`);
  });
  it('kilograms per unit', () => {
    expect(kgForPortions('g', 250, 4)).toBe(1);
    expect(kgForPortions('l', 1.5, 2)).toBe(3);
    expect(kgForPortions('plate', undefined, 5)).toBe(2);
    expect(kgForPortions('piece', undefined, 10)).toBe(1);
  });
});
