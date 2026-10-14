import { ENV } from '../../config/env';
import { HttpError } from './client';
import type { FoodCategory, ScannedProduct } from '../../types';

/**
 * Barcode lookup against Open Food Facts.
 *
 * This is the one third-party call the app makes directly rather than through
 * our backend, and it is allowed to because there is no key involved: Open
 * Food Facts is a free, open database with no authentication, so there is
 * nothing to leak. Anything keyed still goes server-side.
 *
 * Coverage is good for packaged goods and patchy for local Indian brands, so
 * "not found" is a completely normal outcome, not an error — the scanner
 * hands those straight to manual entry.
 */

const BASE = 'https://world.openfoodfacts.org/api/v2/product';

/** Open Food Facts asks callers to identify themselves. */
const USER_AGENT = 'Annapurna/1.0 (https://github.com/AVSHESHCHAUHAN/Annapurna-Food-Waste-Reduction)';

const TIMEOUT_MS = 12_000;

/**
 * Open Food Facts categories are free-form tags like `en:sodas`, so this
 * matches on substrings rather than expecting an exact vocabulary. Order
 * matters: the first hit wins, so the more specific terms come first.
 */
const CATEGORY_HINTS: [string[], FoodCategory][] = [
  [['yogurt', 'yoghurt', 'cheese', 'milk', 'dairy', 'butter', 'cream', 'paneer', 'curd'], 'dairy'],
  [['frozen'], 'frozen'],
  [['beverage', 'drink', 'soda', 'juice', 'water', 'tea', 'coffee', 'cola'], 'beverages'],
  [['fruit', 'banana', 'apple', 'mango', 'orange'], 'fruits'],
  [['vegetable', 'potato', 'tomato', 'onion', 'salad', 'legume'], 'vegetables'],
  [['bread', 'cereal', 'pasta', 'rice', 'flour', 'grain', 'noodle', 'biscuit', 'cracker'], 'grains'],
  [['snack', 'chip', 'crisp', 'chocolate', 'candy', 'sweet', 'confection', 'cookie'], 'snacks'],
];

/**
 * Rough shelf life by category, in days.
 *
 * Open Food Facts does not carry expiry dates — those are printed on the
 * individual pack, not held per product — so this only seeds the date field
 * with something plausible. The user is shown it and expected to correct it
 * against the actual pack, which is why the numbers are deliberately
 * conservative rather than optimistic.
 */
const SHELF_LIFE_DAYS: Record<FoodCategory, number> = {
  dairy: 7,
  fruits: 5,
  vegetables: 5,
  grains: 120,
  snacks: 90,
  beverages: 60,
  frozen: 120,
  other: 30,
};

type OffResponse = {
  status?: number;
  status_verbose?: string;
  code?: string;
  product?: {
    product_name?: string;
    product_name_en?: string;
    generic_name?: string;
    brands?: string;
    quantity?: string;
    categories_tags?: string[];
    image_url?: string;
    image_front_url?: string;
    image_front_small_url?: string;
  };
};

function categoryFrom(tags: string[] | undefined, name: string): FoodCategory {
  const haystack = [...(tags ?? []), name].join(' ').toLowerCase();
  for (const [words, category] of CATEGORY_HINTS) {
    if (words.some((word) => haystack.includes(word))) return category;
  }
  return 'other';
}

/**
 * Open Food Facts stores pack size as free text — "330 ml", "1,5 L", "500g".
 * Anything it cannot parse becomes 1 unit, which the user then corrects.
 */
function parseQuantity(raw: string | undefined): { quantity: number; unit: string } {
  if (!raw) return { quantity: 1, unit: 'pack' };

  const match = raw.trim().toLowerCase().replace(',', '.').match(/([\d.]+)\s*([a-z]+)/);
  if (!match) return { quantity: 1, unit: 'pack' };

  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return { quantity: 1, unit: 'pack' };

  const rawUnit = match[2];
  const unit =
    rawUnit === 'l' ? 'L' : ['g', 'kg', 'ml', 'cl'].includes(rawUnit) ? rawUnit : 'pack';

  // Centilitres are a European habit that means nothing on an Indian shelf.
  if (unit === 'cl') return { quantity: value * 10, unit: 'ml' };

  return { quantity: value, unit };
}

export const productApi = {
  /**
   * Looks a barcode up. Throws a 404 `HttpError` when the product is simply
   * not in the database, which the scanner treats as a normal path rather
   * than a failure.
   */
  async lookup(barcode: string): Promise<ScannedProduct> {
    const url = `${ENV.PRODUCT_API_URL || BASE}/${encodeURIComponent(barcode)}.json`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let payload: OffResponse;
    try {
      const response = await fetch(
        `${url}?fields=product_name,product_name_en,generic_name,brands,quantity,categories_tags,image_url,image_front_url,image_front_small_url`,
        { signal: controller.signal, headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } }
      );
      if (!response.ok) {
        throw new HttpError('Could not reach the product database.', response.status);
      }
      payload = (await response.json()) as OffResponse;
    } catch (err) {
      if (err instanceof HttpError) throw err;
      // An abort and a dead connection are the same thing to the person
      // holding the phone: it did not work, and typing it in is faster than
      // waiting.
      throw new HttpError(
        'Could not reach the product database. Check your connection, or add it by hand.',
        0
      );
    } finally {
      clearTimeout(timer);
    }

    if (payload.status !== 1 || !payload.product) {
      throw new HttpError('That barcode is not in the database.', 404);
    }

    const p = payload.product;
    const name = (p.product_name_en || p.product_name || p.generic_name || '').trim();

    // A record with no usable name is no better than no record — send it to
    // manual entry rather than offering the user a blank row to accept.
    if (!name) throw new HttpError('That barcode is not in the database.', 404);

    const category = categoryFrom(p.categories_tags, `${name} ${p.brands ?? ''}`);
    const { quantity, unit } = parseQuantity(p.quantity);

    return {
      barcode,
      name,
      brand: p.brands?.split(',')[0]?.trim() || undefined,
      category,
      quantity,
      unit,
      suggestedShelfLifeDays: SHELF_LIFE_DAYS[category],
      imageUrl: p.image_front_small_url || p.image_front_url || p.image_url || undefined,
    };
  },
};
