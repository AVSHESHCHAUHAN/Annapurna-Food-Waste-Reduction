import type { FoodCategory } from '../types';

/**
 * Recipe bank used by the suggestion engine.
 *
 * `match` holds the words to look for in an inventory item's name, so
 * "Toned Milk" and "Milk 1L" both match the milk ingredient. `essential`
 * marks an ingredient the dish does not work without — a recipe is only
 * suggested when the essentials are on hand.
 */

export type RecipeIngredient = {
  label: string;
  /** Lower-case fragments matched against inventory item names. */
  match: string[];
  essential: boolean;
  /** Assumed to be in most kitchens, so never counted as missing. */
  staple?: boolean;
};

export type Recipe = {
  id: string;
  name: string;
  description: string;
  timeMinutes: number;
  servings: number;
  category: FoodCategory;
  ingredients: RecipeIngredient[];
  steps: string[];
};

const staple = (label: string, ...match: string[]): RecipeIngredient => ({
  label,
  match: match.length ? match : [label.toLowerCase()],
  essential: false,
  staple: true,
});

export const RECIPES: Recipe[] = [
  {
    id: 'palak-paneer',
    name: 'Palak Paneer',
    description: 'Spinach cooked down with paneer — the fastest way to use a bag of greens before it turns.',
    timeMinutes: 30,
    servings: 3,
    category: 'vegetables',
    ingredients: [
      { label: 'Spinach', match: ['spinach', 'palak'], essential: true },
      { label: 'Paneer', match: ['paneer', 'cottage cheese'], essential: true },
      { label: 'Onion', match: ['onion'], essential: false },
      { label: 'Tomato', match: ['tomato'], essential: false },
      staple('Ginger and garlic', 'ginger', 'garlic'),
      staple('Spices'),
    ],
    steps: [
      'Blanch the spinach for two minutes, then drop it into cold water so it keeps its colour.',
      'Blend the spinach to a coarse purée.',
      'Fry the onion until golden, add ginger-garlic, then the tomato, and cook until it softens.',
      'Stir in the spinach purée and simmer for five minutes.',
      'Add cubed paneer, season, and cook another three minutes.',
    ],
  },
  {
    id: 'paneer-bhurji',
    name: 'Paneer Bhurji',
    description: 'Scrambled paneer with onion and tomato. Fifteen minutes, one pan.',
    timeMinutes: 15,
    servings: 2,
    category: 'dairy',
    ingredients: [
      { label: 'Paneer', match: ['paneer', 'cottage cheese'], essential: true },
      { label: 'Tomato', match: ['tomato'], essential: false },
      { label: 'Onion', match: ['onion'], essential: false },
      { label: 'Capsicum', match: ['capsicum', 'bell pepper'], essential: false },
      staple('Spices'),
    ],
    steps: [
      'Fry the onion until soft, then add the tomato and cook it down.',
      'Crumble in the paneer and stir to coat.',
      'Season, cook for three minutes, and finish with coriander if you have it.',
    ],
  },
  {
    id: 'tomato-rice',
    name: 'Tomato Rice',
    description: 'A one-pot way through a glut of tomatoes and yesterday\'s rice.',
    timeMinutes: 20,
    servings: 3,
    category: 'grains',
    ingredients: [
      { label: 'Tomatoes', match: ['tomato'], essential: true },
      { label: 'Rice', match: ['rice'], essential: true },
      { label: 'Onion', match: ['onion'], essential: false },
      staple('Spices'),
    ],
    steps: [
      'Fry the onion, add chopped tomatoes and cook until they break down completely.',
      'Season well — this is where the flavour comes from.',
      'Fold in cooked rice, warm through, and serve.',
    ],
  },
  {
    id: 'bread-pizza',
    name: 'Bread Pizza',
    description: 'Bread past its best turns into something worth eating in ten minutes.',
    timeMinutes: 12,
    servings: 2,
    category: 'grains',
    ingredients: [
      { label: 'Bread', match: ['bread', 'loaf', 'bun'], essential: true },
      { label: 'Tomato', match: ['tomato'], essential: false },
      { label: 'Onion', match: ['onion'], essential: false },
      { label: 'Capsicum', match: ['capsicum', 'bell pepper'], essential: false },
      { label: 'Cheese or paneer', match: ['cheese', 'paneer'], essential: false },
      staple('Oil and seasoning', 'oil'),
    ],
    steps: [
      'Slice the vegetables thin.',
      'Top each slice of bread with tomato, the other vegetables, then cheese or grated paneer.',
      'Cook covered in a pan on low heat until the base is crisp and the top has melted.',
    ],
  },
  {
    id: 'french-toast',
    name: 'French Toast',
    description: 'Uses up bread, milk and eggs together — the classic end-of-week breakfast.',
    timeMinutes: 15,
    servings: 2,
    category: 'grains',
    ingredients: [
      { label: 'Bread', match: ['bread', 'loaf'], essential: true },
      { label: 'Milk', match: ['milk'], essential: true },
      { label: 'Eggs', match: ['egg'], essential: false },
      staple('Sugar and cinnamon', 'sugar'),
    ],
    steps: [
      'Whisk the milk with eggs and a little sugar.',
      'Soak each slice of bread for a few seconds a side.',
      'Fry on medium heat until golden on both sides.',
    ],
  },
  {
    id: 'kheer',
    name: 'Rice Kheer',
    description: 'A slow, sweet way to finish a carton of milk that is about to turn.',
    timeMinutes: 35,
    servings: 4,
    category: 'dairy',
    ingredients: [
      { label: 'Milk', match: ['milk'], essential: true },
      { label: 'Rice', match: ['rice'], essential: true },
      staple('Sugar'),
      staple('Cardamom'),
    ],
    steps: [
      'Bring the milk to a gentle simmer.',
      'Add washed rice and cook on low, stirring often, until it thickens.',
      'Sweeten to taste and finish with cardamom.',
    ],
  },
  {
    id: 'banana-bread',
    name: 'Banana Bread',
    description: 'The blacker the bananas, the better this works.',
    timeMinutes: 55,
    servings: 6,
    category: 'fruits',
    ingredients: [
      { label: 'Bananas', match: ['banana'], essential: true },
      { label: 'Milk', match: ['milk'], essential: false },
      staple('Flour', 'flour', 'atta', 'maida'),
      staple('Sugar'),
      staple('Oil or butter', 'oil', 'butter'),
    ],
    steps: [
      'Mash the bananas thoroughly.',
      'Mix in the wet ingredients, then fold in the dry ones — do not overmix.',
      'Bake at 175°C for about 45 minutes, until a skewer comes out clean.',
    ],
  },
  {
    id: 'banana-smoothie',
    name: 'Banana Curd Smoothie',
    description: 'Five minutes, and it clears both the overripe bananas and the curd.',
    timeMinutes: 5,
    servings: 2,
    category: 'fruits',
    ingredients: [
      { label: 'Bananas', match: ['banana'], essential: true },
      { label: 'Curd or milk', match: ['curd', 'yogurt', 'yoghurt', 'milk'], essential: true },
      staple('Honey or sugar', 'honey', 'sugar'),
    ],
    steps: ['Blend everything until smooth.', 'Sweeten to taste and drink cold.'],
  },
  {
    id: 'curd-rice',
    name: 'Curd Rice',
    description: 'Cooling, forgiving, and the best use for curd that is turning sour.',
    timeMinutes: 10,
    servings: 2,
    category: 'dairy',
    ingredients: [
      { label: 'Curd', match: ['curd', 'yogurt', 'yoghurt'], essential: true },
      { label: 'Rice', match: ['rice'], essential: true },
      staple('Mustard seeds and curry leaves', 'mustard', 'curry'),
    ],
    steps: [
      'Mash cooked rice into the curd until creamy.',
      'Temper mustard seeds and curry leaves in a little oil and pour over.',
      'Season and serve cold.',
    ],
  },
  {
    id: 'veg-stirfry',
    name: 'Everything Stir-fry',
    description: 'Whatever vegetables are left, in one pan, in fifteen minutes.',
    timeMinutes: 15,
    servings: 3,
    category: 'vegetables',
    ingredients: [
      { label: 'Any vegetables', match: ['tomato', 'capsicum', 'onion', 'carrot', 'peas', 'cabbage', 'beans', 'spinach'], essential: true },
      staple('Oil'),
      staple('Soy sauce or spices', 'soy'),
    ],
    steps: [
      'Cut everything to roughly the same size so it cooks evenly.',
      'Fry on high heat, hardest vegetables first, stirring constantly.',
      'Season at the end — six or seven minutes total, no more.',
    ],
  },
  {
    id: 'peas-pulao',
    name: 'Peas Pulao',
    description: 'Frozen peas and rice, done in one pot.',
    timeMinutes: 25,
    servings: 3,
    category: 'grains',
    ingredients: [
      { label: 'Peas', match: ['peas', 'matar'], essential: true },
      { label: 'Rice', match: ['rice'], essential: true },
      { label: 'Onion', match: ['onion'], essential: false },
      staple('Whole spices'),
    ],
    steps: [
      'Fry whole spices, then the onion until golden.',
      'Add rice and peas, stir for a minute.',
      'Add water, cover, and cook until the rice is done.',
    ],
  },
  {
    id: 'tomato-soup',
    name: 'Tomato Soup',
    description: 'Soft tomatoes are better in soup than in the bin.',
    timeMinutes: 25,
    servings: 3,
    category: 'vegetables',
    ingredients: [
      { label: 'Tomatoes', match: ['tomato'], essential: true },
      { label: 'Onion', match: ['onion'], essential: false },
      { label: 'Milk or cream', match: ['milk', 'cream'], essential: false },
      staple('Salt and pepper', 'salt', 'pepper'),
    ],
    steps: [
      'Simmer tomatoes and onion with a cup of water until completely soft.',
      'Blend, then strain if you want it smooth.',
      'Return to the heat, add a splash of milk, and season.',
    ],
  },
  {
    id: 'apple-crumble',
    name: 'Apple Crumble',
    description: 'Apples going soft are exactly what this wants.',
    timeMinutes: 45,
    servings: 4,
    category: 'fruits',
    ingredients: [
      { label: 'Apples', match: ['apple'], essential: true },
      staple('Flour', 'flour', 'atta', 'maida'),
      staple('Butter'),
      staple('Sugar'),
    ],
    steps: [
      'Slice the apples and toss with sugar and a little cinnamon.',
      'Rub flour, butter and sugar together into coarse crumbs.',
      'Scatter over the fruit and bake at 180°C for 35 minutes.',
    ],
  },
  {
    id: 'masala-toast',
    name: 'Masala Toast',
    description: 'Bread, whatever vegetables are around, and ten minutes.',
    timeMinutes: 10,
    servings: 2,
    category: 'grains',
    ingredients: [
      { label: 'Bread', match: ['bread', 'loaf'], essential: true },
      { label: 'Potato or vegetables', match: ['potato', 'aloo', 'onion', 'tomato', 'capsicum'], essential: false },
      staple('Butter'),
      staple('Chaat masala', 'masala'),
    ],
    steps: [
      'Mash or thinly slice the filling and season it well.',
      'Sandwich between buttered bread.',
      'Toast in a pan until crisp on both sides.',
    ],
  },
];
