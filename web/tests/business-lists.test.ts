import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUSINESS_FEATURES, BUSINESS_TYPES, CUISINES, PAYMENT_OPTIONS, WEEKDAYS } from '../src/lib/business';
import { FOOD_TAGS, OFFERS } from '../src/lib/food';

const server = readFileSync(new URL('../../server/src/types/index.ts', import.meta.url), 'utf8');
const list = (name: string) => {
  const m = server.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`));
  return m ? [...(m[1] as string).matchAll(/'([a-z_]+)'/g)].map((x) => x[1]) : null;
};

describe('business lists match the server', () => {
  it.each([
    ['BUSINESS_TYPES', BUSINESS_TYPES],
    ['CUISINES', CUISINES],
    ['BUSINESS_FEATURES', BUSINESS_FEATURES],
    ['PAYMENT_OPTIONS', PAYMENT_OPTIONS],
    ['WEEKDAYS', WEEKDAYS],
    ['FOOD_TAGS', FOOD_TAGS],
    ['OFFERS', OFFERS],
  ])('%s', (name, values) => {
    expect(list(name)).toEqual([...values]);
  });
});
