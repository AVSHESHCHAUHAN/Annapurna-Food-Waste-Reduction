import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CO2_KG_PER_KG_FOOD, KG_PER_MEAL, KG_PER_PIECE } from '../src/lib/impact';

describe('impact factors', () => {
  it('test mode uses the same factors as the server', () => {
    const server = readFileSync(new URL('../../server/src/config/impact.ts', import.meta.url), 'utf8');
    expect(server).toContain(`export const KG_PER_MEAL = ${KG_PER_MEAL};`);
    expect(server).toContain(`export const CO2_KG_PER_KG_FOOD = ${CO2_KG_PER_KG_FOOD};`);
    expect(server).toContain(`export const KG_PER_PIECE = ${KG_PER_PIECE};`);
  });
});
