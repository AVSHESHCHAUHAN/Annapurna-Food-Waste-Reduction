import { create } from 'zustand';
import { inventoryApi, type NewFoodItem } from '../services/api/inventoryApi';
import { freshnessOf, daysUntil } from '../utils/dates';
import type { ActivityEvent, FoodItem, FreshnessStatus } from '../types';

type InventoryState = {
  items: FoodItem[];
  /** The food log, used by the analytics screen. */
  events: ActivityEvent[];
  loading: boolean;
  /** True on pull-to-refresh, so the list stays visible instead of flashing. */
  refreshing: boolean;
  error: string | null;
  /** The user whose inventory is currently loaded. */
  loadedFor: string | null;

  load: (userId: string, opts?: { refresh?: boolean }) => Promise<void>;
  add: (userId: string, input: NewFoodItem) => Promise<FoodItem | null>;
  update: (userId: string, id: string, patch: Partial<FoodItem>) => Promise<boolean>;
  markConsumed: (userId: string, id: string) => Promise<boolean>;
  /** Food that went in the bin. Counted as waste. */
  discard: (userId: string, id: string) => Promise<boolean>;
  /** A row that should not have been there. Counted as neither. */
  remove: (userId: string, id: string) => Promise<boolean>;
  reset: () => void;

  /** Shared by `discard` and `remove`; not called directly by screens. */
  removeWithReason: (
    userId: string,
    id: string,
    reason: 'discarded' | 'removed'
  ) => Promise<boolean>;
  refreshEvents: (userId: string) => Promise<void>;
};

export const useInventoryStore = create<InventoryState>((set, get) => ({
  items: [],
  events: [],
  loading: false,
  refreshing: false,
  error: null,
  loadedFor: null,

  async load(userId, opts) {
    const refresh = opts?.refresh ?? false;
    set(refresh ? { refreshing: true, error: null } : { loading: true, error: null });
    try {
      const [items, events] = await Promise.all([
        inventoryApi.list(userId),
        inventoryApi.events(userId),
      ]);
      set({ items, events, loading: false, refreshing: false, loadedFor: userId });
    } catch (err) {
      set({
        loading: false,
        refreshing: false,
        error: (err as Error).message ?? 'Could not load your food. Pull down to try again.',
      });
    }
  },

  async add(userId, input) {
    try {
      const item = await inventoryApi.add(userId, input);
      // The log changed too, and the analytics screen reads it live.
      set({ items: [item, ...get().items] });
      void get().refreshEvents(userId);
      return item;
    } catch (err) {
      set({ error: (err as Error).message });
      return null;
    }
  },

  async update(userId, id, patch) {
    // Optimistic: the change shows instantly and is rolled back if the
    // request fails, which keeps editing from feeling laggy.
    const previous = get().items;
    set({ items: previous.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
    try {
      const saved = await inventoryApi.update(userId, id, patch);
      set({ items: get().items.map((i) => (i.id === id ? saved : i)) });
      if (patch.consumed !== undefined) void get().refreshEvents(userId);
      return true;
    } catch (err) {
      set({ items: previous, error: (err as Error).message });
      return false;
    }
  },

  markConsumed(userId, id) {
    return get().update(userId, id, { consumed: true });
  },

  discard(userId, id) {
    return get().removeWithReason(userId, id, 'discarded');
  },

  remove(userId, id) {
    return get().removeWithReason(userId, id, 'removed');
  },

  async removeWithReason(userId, id, reason) {
    const previous = get().items;
    set({ items: previous.filter((i) => i.id !== id) });
    try {
      await inventoryApi.remove(userId, id, reason);
      void get().refreshEvents(userId);
      return true;
    } catch (err) {
      set({ items: previous, error: (err as Error).message });
      return false;
    }
  },

  async refreshEvents(userId) {
    try {
      set({ events: await inventoryApi.events(userId) });
    } catch {
      // The log is for reporting, not for the action that just succeeded —
      // failing to re-read it must never surface as an error.
    }
  },

  reset: () =>
    set({ items: [], events: [], loading: false, refreshing: false, error: null, loadedFor: null }),
}));

/* ------------------------------------------------------------------ */
/* Selectors — pure functions over the item list, shared by every screen */
/* ------------------------------------------------------------------ */

/** Everything still in the kitchen. Consumed items stay for the impact maths. */
export function activeItems(items: FoodItem[]): FoodItem[] {
  return items.filter((i) => !i.consumed);
}

export function statusOf(item: FoodItem): FreshnessStatus {
  return freshnessOf(item.expiryDate);
}

/** Soonest expiry first — the order that matters on the home screen. */
export function byUrgency(items: FoodItem[]): FoodItem[] {
  return [...items].sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));
}

export function needsAttention(items: FoodItem[]): FoodItem[] {
  return byUrgency(activeItems(items).filter((i) => statusOf(i) !== 'fresh'));
}

export function inventoryCounts(items: FoodItem[]) {
  const active = activeItems(items);
  return {
    total: active.length,
    fresh: active.filter((i) => statusOf(i) === 'fresh').length,
    expiring: active.filter((i) => statusOf(i) === 'expiring').length,
    expired: active.filter((i) => statusOf(i) === 'expired').length,
  };
}

/**
 * Impact figures, computed only from what the user actually recorded.
 * Items marked consumed count as saved; nothing is estimated or invented.
 */
export function impactFrom(items: FoodItem[]) {
  const consumed = items.filter((i) => i.consumed);
  const moneySaved = consumed.reduce((sum, i) => sum + (i.price ?? 0), 0);
  return {
    itemsSaved: consumed.length,
    moneySaved,
    tracked: items.length,
  };
}
