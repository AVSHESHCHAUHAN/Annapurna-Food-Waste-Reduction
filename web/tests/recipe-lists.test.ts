import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIETS, ITEM_KINDS, MAX_AMOUNT, MAX_ITEMS, MAX_NAME, MAX_SERVES } from '../src/lib/recipes';

const server = readFileSync(new URL('../../server/src/config/recipes.ts', import.meta.url), 'utf8');
const list = (name: string) => {
  const m = server.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`));
  return m ? [...(m[1] as string).matchAll(/'([a-z_]+)'/g)].map((x) => x[1]) : null;
};
const number = (name: string) => Number(server.match(new RegExp(`export const ${name} = (\\d+);`))?.[1]);

describe('recipe rules match the server', () => {
  it.each([
    ['ITEM_KINDS', ITEM_KINDS],
    ['DIETS', DIETS],
  ])('%s', (name, values) => expect(list(name)).toEqual([...values]));
  it.each([
    ['MAX_ITEMS', MAX_ITEMS],
    ['MAX_NAME', MAX_NAME],
    ['MAX_AMOUNT', MAX_AMOUNT],
    ['MAX_SERVES', MAX_SERVES],
  ])('%s', (name, value) => expect(number(name)).toBe(value));
});
