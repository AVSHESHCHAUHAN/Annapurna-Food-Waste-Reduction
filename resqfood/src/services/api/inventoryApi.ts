import { ENV } from '../../config/env';
import { request } from './client';
import { mockInventory } from '../mock/mockInventory';
import { mediaApi } from './mediaApi';
import type { ActivityEvent, FoodItem } from '../../types';

export type NewFoodItem = Omit<FoodItem, 'id' | 'userId' | 'createdAt' | 'consumed'>;

/**
 * Inventory API. Same pattern as authApi: one demo-mode check per call,
 * identical signatures either way, so no screen changes when the real
 * backend arrives.
 *
 * `userId` is passed explicitly in demo mode because there is no server to
 * infer it from the token; the real endpoints take it from the JWT and
 * ignore the argument.
 */
export const inventoryApi = {
  list(userId: string): Promise<FoodItem[]> {
    if (ENV.DEMO_MODE) return mockInventory.list(userId);
    return request<FoodItem[]>('/inventory');
  },

  /** The food log — what was used, what was thrown out, and when. */
  events(userId: string): Promise<ActivityEvent[]> {
    if (ENV.DEMO_MODE) return mockInventory.events(userId);
    return request<ActivityEvent[]>('/inventory/activity');
  },

  get(userId: string, id: string): Promise<FoodItem> {
    if (ENV.DEMO_MODE) return mockInventory.get(userId, id);
    return request<FoodItem>(`/inventory/${id}`);
  },

  async add(userId: string, input: NewFoodItem): Promise<FoodItem> {
    if (ENV.DEMO_MODE) return mockInventory.add(userId, input);
    // The photo is uploaded first and only its URL is saved — a base64
    // string in the document would come back on every list request.
    const imageUrl = await mediaApi.toStorableUrl(input.imageUrl);
    return request<FoodItem>('/inventory', { method: 'POST', body: { ...input, imageUrl } });
  },

  async update(userId: string, id: string, patch: Partial<FoodItem>): Promise<FoodItem> {
    if (ENV.DEMO_MODE) return mockInventory.update(userId, id, patch);
    const body =
      patch.imageUrl === undefined
        ? patch
        : { ...patch, imageUrl: await mediaApi.toStorableUrl(patch.imageUrl) };
    return request<FoodItem>(`/inventory/${id}`, { method: 'PATCH', body });
  },

  /**
   * `reason` is what separates food that was wasted from a row that should
   * never have been there. It is sent to the backend for the same reason it
   * is recorded here: the figures are only honest if the difference is kept.
   */
  remove(
    userId: string,
    id: string,
    reason: 'discarded' | 'removed' = 'removed'
  ): Promise<{ id: string }> {
    if (ENV.DEMO_MODE) return mockInventory.remove(userId, id, reason);
    return request<{ id: string }>(`/inventory/${id}?reason=${reason}`, { method: 'DELETE' });
  },
};
