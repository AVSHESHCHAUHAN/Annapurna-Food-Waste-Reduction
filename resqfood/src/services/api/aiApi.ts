import { ENV } from '../../config/env';
import { request } from './client';
import { mockAI, type AIReply } from '../mock/mockAI';
import { matchRecipes, type RecipeMatch } from '../../utils/recipeMatch';
import type { FoodItem } from '../../types';

/**
 * Annapurna AI.
 *
 * The request goes to our own backend, which holds the model provider's key
 * and calls it server-side. The inventory is sent as context so answers are
 * about the user's actual food — but no provider credential ever reaches
 * the device, which is why there is no model SDK in this app.
 */
export const aiApi = {
  ask(question: string, items: FoodItem[]): Promise<AIReply> {
    if (ENV.DEMO_MODE) return mockAI.ask(question, items);
    return request<AIReply>('/ai/ask', {
      method: 'POST',
      body: {
        question,
        // Only what the answer needs — not the whole record.
        inventory: items
          .filter((i) => !i.consumed)
          .map((i) => ({ name: i.name, category: i.category, expiryDate: i.expiryDate })),
      },
    });
  },

  /**
   * Recipe suggestions stay on-device even against a live backend: the
   * matching is deterministic and instant, and sending the inventory over
   * the network to get the same answer back would be slower and less
   * private for no gain.
   */
  async recipes(items: FoodItem[]): Promise<RecipeMatch[]> {
    if (ENV.DEMO_MODE) return mockAI.recipes(items);
    return matchRecipes(items, 6);
  },
};

export type { AIReply };
