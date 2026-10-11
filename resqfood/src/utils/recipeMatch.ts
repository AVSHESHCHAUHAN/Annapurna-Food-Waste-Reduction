import { RECIPES, type Recipe, type RecipeIngredient } from '../constants/recipes';
import { freshnessOf, daysUntil } from './dates';
import type { FoodItem } from '../types';

/**
 * Matches the user's actual inventory against the recipe bank.
 *
 * The ranking deliberately favours recipes that use food which is about to
 * go off, not recipes that use the most ingredients — the point of the app
 * is to catch things before they are wasted.
 */

export type RecipeMatch = {
  recipe: Recipe;
  /** Inventory items this recipe would use. */
  uses: FoodItem[];
  /** Ingredients the user does not appear to have (staples excluded). */
  missing: RecipeIngredient[];
  /** Of `uses`, the ones that are expiring or already past their date. */
  urgent: FoodItem[];
  score: number;
};

function itemMatches(item: FoodItem, ingredient: RecipeIngredient): boolean {
  const name = item.name.toLowerCase();
  return ingredient.match.some((fragment) => name.includes(fragment));
}

export function matchRecipes(items: FoodItem[], limit = 6): RecipeMatch[] {
  const available = items.filter((i) => !i.consumed);

  const matches: RecipeMatch[] = RECIPES.map((recipe) => {
    const uses: FoodItem[] = [];
    const missing: RecipeIngredient[] = [];

    for (const ingredient of recipe.ingredients) {
      // Where an ingredient accepts alternatives ("curd or milk"), reach for
      // whichever the user needs to use up first. Picking the first match in
      // inventory order would send them to the fresher one, which is the
      // opposite of the point.
      const candidates = available
        .filter((item) => itemMatches(item, ingredient))
        .sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));

      // Guard against one inventory item satisfying two ingredients.
      const found = candidates.find((c) => !uses.some((u) => u.id === c.id));

      if (found) uses.push(found);
      else if (candidates.length === 0 && !ingredient.staple) missing.push(ingredient);
    }

    const essentials = recipe.ingredients.filter((i) => i.essential);
    const essentialsMet = essentials.every((ingredient) =>
      available.some((item) => itemMatches(item, ingredient))
    );

    const urgent = uses.filter((item) => freshnessOf(item.expiryDate) !== 'fresh');

    // Each matched item is worth a little; each urgent one a lot more.
    // Missing non-staples cost a point, so "nearly makeable" ranks above
    // "needs a shopping trip".
    let score = uses.length * 2 + urgent.length * 6 - missing.length;

    // Something expiring today or already past is the most pressing case.
    const soonest = urgent.reduce(
      (min, item) => Math.min(min, daysUntil(item.expiryDate)),
      Number.POSITIVE_INFINITY
    );
    if (Number.isFinite(soonest) && soonest <= 1) score += 4;

    if (!essentialsMet) score = -1;

    return { recipe, uses, missing, urgent, score };
  });

  return matches
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Recipes that specifically use a single item — used from the item screen. */
export function recipesUsing(item: FoodItem, items: FoodItem[], limit = 4): RecipeMatch[] {
  return matchRecipes(items, RECIPES.length)
    .filter((m) => m.uses.some((u) => u.id === item.id))
    .slice(0, limit);
}
