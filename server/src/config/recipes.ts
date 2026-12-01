/**
 * The recipe helper's rules. ONE place: the route, the service and the tests
 * read these; the app mirrors the lists (`web/src/lib/recipes.ts`,
 * checked by `tests/recipe-lists.test.ts` in the web app).
 */

/** What kind of food each item is. Leftovers are cooked food. */
export const ITEM_KINDS = ['leftover', 'vegetable', 'fruit', 'dairy', 'grocery', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const DIETS = ['any', 'veg', 'jain'] as const;
export type Diet = (typeof DIETS)[number];

export const RECIPE_LANGUAGES = ['en', 'hi'] as const;
export type RecipeLanguage = (typeof RECIPE_LANGUAGES)[number];

export const MAX_ITEMS = 15;
export const MAX_NAME = 60;
export const MAX_AMOUNT = 30;
export const MAX_SERVES = 10;

/** Recipes asked for per request. */
export const RECIPES_PER_ANSWER = 3;

/**
 * Every request is paid for by us. Two guards, both counted in the database
 * before the model is called, both per Indian calendar day:
 *  - per person (`RECIPES_PER_DAY`, default 3)
 *  - for the whole server (`RECIPES_PER_DAY_TOTAL`, default 15), so a burst
 *    of new accounts cannot run up a bill either.
 * A request that fails on our side or the model's is given back.
 */
export const DEFAULT_PER_DAY = 3;
export const DEFAULT_PER_DAY_TOTAL = 15;

/** The key every request counts against for the server-wide limit. */
export const TOTAL_KEY = 'recipes:all';
