import { describe, expect, it } from 'vitest';
import { createDemoRecipes } from './recipes';
import { AuthError } from './types';

describe('test-mode recipe ideas', () => {
  it('counts the daily limit like the server and says it is a sample', async () => {
    const api = createDemoRecipes(2);
    expect(await api.status()).toEqual({ enabled: true, limit: 2, remaining: 2 });
    const ask = { items: [{ name: 'Rice', kind: 'leftover' as const }], diet: 'veg' as const, serves: 2, language: 'en' as const };
    expect(await api.ask(ask)).toMatchObject({ sample: true, remaining: 1 });
    expect(await api.ask(ask)).toMatchObject({ remaining: 0 });
    await expect(api.ask(ask)).rejects.toSatisfy((e: unknown) => e instanceof AuthError && e.serverCode === 'daily_limit');
  });
});
