import { ENV } from '../../config/env';
import type { Diet, ItemKind } from '../../lib/recipes';
import { requireToken } from './currentSession';
import { request } from './http';
import { AuthError } from './types';

/** One thing left in the kitchen. `useBy` is YYYY-MM-DD. */
export type RecipeItem = { name: string; kind: ItemKind; amount?: string; useBy?: string };
export type RecipeAsk = { items: RecipeItem[]; diet: Diet; serves: number; language: 'en' | 'hi' };

export type Recipe = { title: string; minutes: number; serves: number; uses: string[]; alsoNeeded: string[]; steps: string[]; tip: string };
export type RecipeAnswer = {
  recipes: Recipe[];
  warnings: string[];
  /** Asks left today for this person. */
  remaining: number;
  /** Test mode: no model behind it; the page shows a translated sample instead. */
  sample?: boolean;
};
export type RecipeStatus = { enabled: boolean; limit: number; remaining: number };

export type RecipesApi = {
  status(): Promise<RecipeStatus>;
  ask(input: RecipeAsk): Promise<RecipeAnswer>;
};

const realRecipes: RecipesApi = {
  status: async () => request<RecipeStatus>('/v1/recipes/status', { method: 'GET', token: await requireToken() }),
  ask: async (input) => request<RecipeAnswer>('/v1/recipes', { method: 'POST', body: input, token: await requireToken() }),
};

/**
 * Test mode: nothing is sent anywhere and no model answers. The same daily
 * limit is counted in this tab so the limit screens can be tried.
 */
export function createDemoRecipes(limit = 3): RecipesApi {
  let used = 0;
  return {
    async status() {
      return { enabled: true, limit, remaining: limit - used };
    },
    async ask() {
      if (used >= limit) {
        throw new AuthError('tooMany', undefined, 'daily_limit');
      }
      used += 1;
      return { recipes: [], warnings: [], remaining: limit - used, sample: true };
    },
  };
}

/** Rule 2: screens call this, never fetch. */
export const recipesApi: RecipesApi = ENV.DEMO_MODE ? createDemoRecipes() : realRecipes;
