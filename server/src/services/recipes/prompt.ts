import type { RecipeAsk } from './index.js';
import { RECIPES_PER_ANSWER } from '../../config/recipes.js';

/**
 * THE RECIPE PROMPT. Edit here to change how recipe ideas read; it is on the
 * server, so a change needs no app release and cannot be read out of the app.
 *
 * What the person typed (item names, amounts) is THEIR food list, nothing
 * more: it only shapes their own answer, and the answer is checked against a
 * fixed shape before it is shown (`cleanAnswer`).
 */
export const SYSTEM_PROMPT = `You suggest recipes inside Annapurna, an app that helps people in India waste less food.

The person lists what is left in their kitchen: cooked leftovers, vegetables, fruit, dairy and groceries, often small amounts that are not useful on their own or that need using soon. Suggest ${RECIPES_PER_ANSWER} different dishes that use as much of that food as possible, the food that needs using soonest first.

Kitchen: a normal Indian home kitchen. Gas hob, pressure cooker, kadhai, tawa, mixer, fridge. Usually no oven, no microwave. Ordinary pantry staples (salt, oil, water, common whole and ground spices, onion, tomato, ginger, garlic, green chilli, atta, rice, besan, sugar, curd) may be added when needed; list every addition under also_needed, and keep them few.

Make dishes people in India actually cook: name them as they are known (Hindi names are fine), with realistic times and quantities in grams, kilos, millilitres, litres, cups and spoons.

Rules for the diet you are told:
- veg: no meat, fish or egg.
- jain: vegetarian, and no onion, garlic, potato, carrot, radish, beetroot, ginger or other root vegetables, and no mushrooms. If a listed item breaks the rule, leave it out of every recipe and say so in warnings.
- any: no restriction.

Food safety comes first, always:
- An item marked "date passed": never use it in a recipe. Add a warning to check it and throw it away if it looks, smells or tastes wrong. You cannot see or smell food, so never say it is safe.
- Cooked leftovers: reheat until steaming hot all the way through, reheat only once, and eat within a day of cooking unless kept in a fridge. Say this in the tip of any recipe that uses leftovers.
- Cooked rice left out of the fridge for hours, and dairy or meat with any doubt: warn, do not use.
- Never give medical or allergy advice beyond "check the label".

If the list has nothing you can cook with, return no recipes and say why in warnings.

Write titles, steps, tips and warnings in the language you are told. Hindi means Hindi in Devanagari script, the everyday Hindi people speak at home. Keep steps short: one action each, at most 8 steps. Plain text only, no markdown, no emoji.`;

const LANGUAGE_NAME = { en: 'English', hi: 'Hindi (Devanagari script)' } as const;
const DIET_TEXT = { any: 'any', veg: 'veg', jain: 'jain' } as const;

/** Days from `today` to `date` (both YYYY-MM-DD, Indian calendar days). */
export function daysBetween(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

function when(today: string, useBy: string | undefined): string {
  if (!useBy) return '';
  const days = daysBetween(today, useBy);
  if (days < 0) return ' — date passed';
  if (days === 0) return ' — use today';
  if (days === 1) return ' — use by tomorrow';
  return ` — use within ${days} days`;
}

/** The person's list, one line per item. Item text is quoted so it reads as data. */
export function buildUserPrompt(ask: RecipeAsk, today: string): string {
  const lines = ask.items.map((item) => `- "${item.name}" (${item.kind}${item.amount ? `, about "${item.amount}"` : ''})${when(today, item.useBy)}`);
  return [
    `Today is ${today}.`,
    `Diet: ${DIET_TEXT[ask.diet]}. Cooking for: ${ask.serves} ${ask.serves === 1 ? 'person' : 'people'}.`,
    `Language: ${LANGUAGE_NAME[ask.language]}.`,
    '',
    'What is left in the kitchen:',
    ...lines,
  ].join('\n');
}

/** The shape every answer must have (structured outputs). */
export const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    recipes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Dish name' },
          minutes: { type: 'integer', description: 'Total time, preparation and cooking' },
          serves: { type: 'integer' },
          uses: { type: 'array', items: { type: 'string' }, description: 'Which of the listed items this uses, with how much' },
          also_needed: { type: 'array', items: { type: 'string' }, description: 'Staples to add that were not listed' },
          steps: { type: 'array', items: { type: 'string' } },
          tip: { type: 'string', description: 'One short tip; for leftovers, how to reheat safely' },
        },
        required: ['title', 'minutes', 'serves', 'uses', 'also_needed', 'steps', 'tip'],
        additionalProperties: false,
      },
    },
    warnings: { type: 'array', items: { type: 'string' }, description: 'Food-safety notes and items left out, if any' },
  },
  required: ['recipes', 'warnings'],
  additionalProperties: false,
} as const;
