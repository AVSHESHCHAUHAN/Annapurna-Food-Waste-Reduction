import { z } from 'zod';
import { check } from '../../config/permissions.js';
import { DIETS, ITEM_KINDS, MAX_AMOUNT, MAX_ITEMS, MAX_NAME, MAX_SERVES, RECIPE_LANGUAGES, RECIPES_PER_ANSWER, TOTAL_KEY, type Diet, type ItemKind, type RecipeLanguage } from '../../config/recipes.js';
import type { Repositories } from '../../db/repositories.js';
import type { StoredUser } from '../../types/index.js';
import { ApiError } from '../../utils/errors.js';
import { daysBetween } from './prompt.js';

/**
 * Recipe ideas from what is left in a kitchen (Claude). The route is thin;
 * everything that decides something is here.
 *
 * Order of a request: permission → input → per-person slot → server-wide
 * slot → the model. Any failure after a slot was taken gives it back, so
 * people are only counted for answers they got.
 */

export type RecipeItem = { name: string; kind: ItemKind; amount?: string; useBy?: string };
export type RecipeAsk = { items: RecipeItem[]; diet: Diet; serves: number; language: RecipeLanguage };

export type Recipe = { title: string; minutes: number; serves: number; uses: string[]; alsoNeeded: string[]; steps: string[]; tip: string };
export type RecipeAnswer = { recipes: Recipe[]; warnings: string[] };

/** Whatever calls the model. Tests pass a fake; production passes `claudeRecipes` (`claude.ts`). */
export type RecipeModel = (ask: RecipeAsk, today: string) => Promise<RecipeAnswer>;

export type RecipeDeps = {
  repos: Repositories;
  now: () => Date;
  /** null: no key on this server, the feature is off. */
  model: RecipeModel | null;
  perDay: number;
  perDayTotal: number;
};

const IST_MS = 330 * 60_000;
/** Today in India, YYYY-MM-DD: the day the limits count. */
export const indianDay = (now: Date): string => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDate = (text: string) => DATE.test(text) && new Date(`${text}T00:00:00Z`).toISOString().startsWith(text);

const itemSchema = z.object({
  name: z.string().trim().min(1, 'Name each item.').max(MAX_NAME, `At most ${MAX_NAME} letters per item.`),
  kind: z.enum(ITEM_KINDS),
  amount: z.string().trim().max(MAX_AMOUNT, `At most ${MAX_AMOUNT} letters for an amount.`).optional(),
  useBy: z.string().refine(isRealDate, 'Use a real date.').optional(),
});

const askSchema = z.object({
  diet: z.enum(DIETS).default('any'),
  serves: z.number().int().min(1).max(MAX_SERVES).default(2),
  language: z.enum(RECIPE_LANGUAGES).default('en'),
});

/** No z.array in the server until zod 4 (CLAUDE.md): the list is bounded first, then each item is checked. */
export function parseAsk(body: unknown): RecipeAsk {
  const input = (body ?? {}) as Record<string, unknown>;
  const raw = input.items;
  if (!Array.isArray(raw) || raw.length === 0) throw ApiError.badRequest('Add at least one item.', 'items');
  if (raw.length > MAX_ITEMS) throw ApiError.badRequest(`At most ${MAX_ITEMS} items.`, 'items');
  const items = raw.map((item) => {
    const parsed = itemSchema.safeParse(item);
    if (!parsed.success) throw ApiError.badRequest(parsed.error.issues[0]?.message ?? 'Check this item.', 'items');
    const { name, kind, amount, useBy } = parsed.data;
    return { name, kind, ...(amount ? { amount } : {}), ...(useBy ? { useBy } : {}) };
  });
  const rest = askSchema.safeParse({ diet: input.diet, serves: input.serves, language: input.language });
  if (!rest.success) throw ApiError.badRequest(rest.error.issues[0]?.message ?? 'Check the form.', String(rest.error.issues[0]?.path[0] ?? ''));
  return { items, ...rest.data };
}

/* ------------------------- What the model sent back ------------------------- */

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const texts = (value: unknown, maxItems: number, maxLength: number): string[] =>
  Array.isArray(value) ? value.slice(0, maxItems).map((v) => text(v, maxLength)).filter(Boolean) : [];
const whole = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;

/**
 * The answer as shown: fixed fields, bounded lengths and counts, nothing else.
 * Structured outputs already guarantee the shape; this is the backstop, and
 * it keeps a runaway answer from filling a phone screen.
 */
export function cleanAnswer(raw: unknown, serves: number): RecipeAnswer {
  const body = (raw ?? {}) as Record<string, unknown>;
  const recipes = (Array.isArray(body.recipes) ? body.recipes : [])
    .slice(0, RECIPES_PER_ANSWER)
    .map((r) => {
      const recipe = (r ?? {}) as Record<string, unknown>;
      return {
        title: text(recipe.title, 80),
        minutes: whole(recipe.minutes, 1, 600, 30),
        serves: whole(recipe.serves, 1, MAX_SERVES, serves),
        uses: texts(recipe.uses, MAX_ITEMS, 100),
        alsoNeeded: texts(recipe.also_needed, 12, 80),
        steps: texts(recipe.steps, 8, 300),
        tip: text(recipe.tip, 300),
      };
    })
    .filter((r) => r.title && r.steps.length > 0);
  return { recipes, warnings: texts(body.warnings, 6, 300) };
}

/* --------------------------------- Limits --------------------------------- */

export type RecipeStatus = { enabled: boolean; limit: number; remaining: number };

export async function recipeStatus(deps: RecipeDeps, user: StoredUser): Promise<RecipeStatus> {
  refuse(user);
  if (!deps.model) return { enabled: false, limit: deps.perDay, remaining: 0 };
  const used = await deps.repos.usage.used(personKey(user.id), indianDay(deps.now()));
  return { enabled: true, limit: deps.perDay, remaining: Math.max(0, deps.perDay - used) };
}

const personKey = (userId: string) => `recipes:${userId}`;

function refuse(user: StoredUser): void {
  const result = check(user, 'get_recipes');
  if (!result.ok) throw new ApiError("You can't do this yet.", result.reason === 'not_signed_in' ? 401 : 403, undefined, result.reason);
}

export async function getRecipes(deps: RecipeDeps, user: StoredUser, body: unknown): Promise<RecipeAnswer & { remaining: number }> {
  refuse(user);
  if (!deps.model) throw new ApiError('Recipe ideas are not switched on yet.', 503, undefined, 'recipes_off');
  const ask = parseAsk(body);
  const today = indianDay(deps.now());
  // An item far in the past or future is a typo, not food.
  for (const item of ask.items) {
    if (item.useBy && Math.abs(daysBetween(today, item.useBy)) > 730) throw ApiError.badRequest('Check the dates.', 'items');
  }

  const mine = personKey(user.id);
  if (!(await deps.repos.usage.take(mine, today, deps.perDay))) {
    throw new ApiError('That is all the recipe ideas for today. Come back tomorrow.', 429, undefined, 'daily_limit');
  }
  if (!(await deps.repos.usage.take(TOTAL_KEY, today, deps.perDayTotal))) {
    await deps.repos.usage.giveBack(mine, today);
    throw new ApiError('Recipe ideas are busy today. Please try again tomorrow.', 503, undefined, 'busy_today');
  }

  try {
    const answer = await deps.model(ask, today);
    const used = await deps.repos.usage.used(mine, today);
    return { ...answer, remaining: Math.max(0, deps.perDay - used) };
  } catch (err) {
    await Promise.all([deps.repos.usage.giveBack(mine, today), deps.repos.usage.giveBack(TOTAL_KEY, today)]);
    throw err;
  }
}
