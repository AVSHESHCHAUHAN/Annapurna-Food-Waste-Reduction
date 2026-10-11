import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ActivityEvent, ActivityKind, FoodItem } from '../../types';
import { daysFromNow } from '../../utils/dates';
import { HttpError } from '../api/client';

/**
 * Demo-mode inventory.
 *
 * Expiry dates are generated relative to today rather than hard-coded, so
 * the fresh / expiring / expired states are always represented no matter
 * when the app is opened.
 */

const delay = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));

function seed(userId: string): FoodItem[] {
  const base = (
    partial: Omit<FoodItem, 'id' | 'userId' | 'createdAt' | 'consumed'> & { consumed?: boolean }
  ): FoodItem => ({
    id: `f_${Math.random().toString(36).slice(2, 9)}`,
    userId,
    consumed: false,
    createdAt: new Date().toISOString(),
    ...partial,
  });

  return [
    base({
      name: 'Milk',
      category: 'dairy',
      quantity: 1,
      unit: 'L',
      purchaseDate: daysFromNow(-4),
      expiryDate: daysFromNow(1),
      storageLocation: 'fridge',
      price: 68,
    }),
    base({
      name: 'Spinach',
      category: 'vegetables',
      quantity: 250,
      unit: 'g',
      purchaseDate: daysFromNow(-3),
      expiryDate: daysFromNow(0),
      storageLocation: 'fridge',
      price: 40,
      notes: 'For palak paneer',
    }),
    base({
      name: 'Bread',
      category: 'grains',
      quantity: 1,
      unit: 'loaf',
      purchaseDate: daysFromNow(-2),
      expiryDate: daysFromNow(2),
      storageLocation: 'counter',
      price: 55,
    }),
    base({
      name: 'Tomatoes',
      category: 'vegetables',
      quantity: 500,
      unit: 'g',
      purchaseDate: daysFromNow(-2),
      expiryDate: daysFromNow(3),
      storageLocation: 'fridge',
      price: 30,
    }),
    base({
      name: 'Paneer',
      category: 'dairy',
      quantity: 200,
      unit: 'g',
      purchaseDate: daysFromNow(-1),
      expiryDate: daysFromNow(4),
      storageLocation: 'fridge',
      price: 90,
    }),
    base({
      name: 'Bananas',
      category: 'fruits',
      quantity: 6,
      unit: 'pcs',
      purchaseDate: daysFromNow(-3),
      expiryDate: daysFromNow(-1),
      storageLocation: 'counter',
      price: 50,
    }),
    base({
      name: 'Curd',
      category: 'dairy',
      quantity: 400,
      unit: 'g',
      purchaseDate: daysFromNow(-5),
      expiryDate: daysFromNow(-2),
      storageLocation: 'fridge',
      price: 45,
    }),
    base({
      name: 'Basmati Rice',
      category: 'grains',
      quantity: 5,
      unit: 'kg',
      purchaseDate: daysFromNow(-20),
      expiryDate: daysFromNow(240),
      storageLocation: 'pantry',
      price: 620,
    }),
    base({
      name: 'Frozen Peas',
      category: 'frozen',
      quantity: 500,
      unit: 'g',
      purchaseDate: daysFromNow(-12),
      expiryDate: daysFromNow(120),
      storageLocation: 'freezer',
      price: 110,
    }),
    base({
      name: 'Orange Juice',
      category: 'beverages',
      quantity: 1,
      unit: 'L',
      purchaseDate: daysFromNow(-2),
      expiryDate: daysFromNow(6),
      storageLocation: 'fridge',
      price: 130,
    }),
    base({
      name: 'Apples',
      category: 'fruits',
      quantity: 4,
      unit: 'pcs',
      purchaseDate: daysFromNow(-5),
      expiryDate: daysFromNow(8),
      storageLocation: 'fridge',
      price: 160,
    }),
    base({
      name: 'Biscuits',
      category: 'snacks',
      quantity: 2,
      unit: 'packs',
      purchaseDate: daysFromNow(-8),
      expiryDate: daysFromNow(90),
      storageLocation: 'pantry',
      price: 60,
    }),
    // A couple already used, so the impact numbers are not zero on day one.
    base({
      name: 'Onions',
      category: 'vegetables',
      quantity: 1,
      unit: 'kg',
      purchaseDate: daysFromNow(-10),
      expiryDate: daysFromNow(10),
      storageLocation: 'pantry',
      price: 45,
      consumed: true,
    }),
    base({
      name: 'Eggs',
      category: 'other',
      quantity: 12,
      unit: 'pcs',
      purchaseDate: daysFromNow(-9),
      expiryDate: daysFromNow(5),
      storageLocation: 'fridge',
      price: 96,
      consumed: true,
    }),
  ];
}

/** Per-user store, so signing in as a different demo account is a clean slate. */
const byUser = new Map<string, FoodItem[]>();

/**
 * Demo data is written to AsyncStorage as well as held in memory.
 *
 * Without this, closing the app would silently throw away everything the
 * user added — which reads as a bug rather than as "this is a demo". The
 * real backend makes this redundant; it is only used when DEMO_MODE is on.
 */
const storageKey = (userId: string) => `resqfood.demo-inventory.${userId}`;

type Saved = { seededAt: string; items: FoodItem[] };

/** Seed dates are relative to the day they were made, so a long-abandoned
 *  demo would show everything expired. Past this, start fresh instead. */
const SEED_STALE_AFTER_DAYS = 14;

/** When this user's data was first seeded. Held separately from the save
 *  timestamp: refreshing it on every write would mean the staleness check
 *  above could never fire for anyone who keeps using the app. */
const seededAt = new Map<string, string>();

async function hydrate(userId: string): Promise<void> {
  if (byUser.has(userId)) return;
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (raw) {
      const saved = JSON.parse(raw) as Saved;
      const ageDays = (Date.now() - new Date(saved.seededAt).getTime()) / 86_400_000;
      if (Array.isArray(saved.items) && ageDays < SEED_STALE_AFTER_DAYS) {
        byUser.set(userId, saved.items);
        seededAt.set(userId, saved.seededAt);
        return;
      }
    }
  } catch {
    // Unreadable or malformed storage just means we start from the seed data.
  }
  byUser.set(userId, seed(userId));
  seededAt.set(userId, new Date().toISOString());
  void persist(userId);
}

async function persist(userId: string): Promise<void> {
  try {
    const payload: Saved = {
      seededAt: seededAt.get(userId) ?? new Date().toISOString(),
      items: byUser.get(userId) ?? [],
    };
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(payload));
  } catch {
    // Best effort — a failed write must never break the action itself.
  }
}

function itemsFor(userId: string): FoodItem[] {
  if (!byUser.has(userId)) {
    byUser.set(userId, seed(userId));
    seededAt.set(userId, new Date().toISOString());
  }
  return byUser.get(userId)!;
}

/* ---------------------------- Activity log ---------------------------- */

/**
 * The food log.
 *
 * Kept separately from the items because the whole point of it is to outlive
 * them: once something is thrown out, the row is gone, and with it any chance
 * of ever reporting that it was wasted. Events are how the app can say
 * "you threw away four things this month" truthfully.
 */
const eventsByUser = new Map<string, ActivityEvent[]>();
const eventsKey = (userId: string) => `resqfood.demo-activity.${userId}`;

function record(userId: string, item: FoodItem, kind: ActivityKind): void {
  const event: ActivityEvent = {
    id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    itemId: item.id,
    name: item.name,
    category: item.category,
    quantity: item.quantity,
    unit: item.unit,
    price: item.price,
    kind,
    at: new Date().toISOString(),
  };
  eventsByUser.set(userId, [event, ...(eventsByUser.get(userId) ?? [])]);
  void persistEvents(userId);
}

/**
 * Undo a "marked as used".
 *
 * Putting an item back in the inventory has to take the saved figure back
 * down with it, or the numbers drift upwards every time someone corrects a
 * mis-tap.
 */
function unrecordConsumed(userId: string, itemId: string): void {
  const log = eventsByUser.get(userId) ?? [];
  const index = log.findIndex((e) => e.itemId === itemId && e.kind === 'consumed');
  if (index === -1) return;
  eventsByUser.set(userId, [...log.slice(0, index), ...log.slice(index + 1)]);
  void persistEvents(userId);
}

/**
 * A few weeks of history for the demo account.
 *
 * Without it the analytics screen is a set of dashes on first open, which
 * shows nothing about what the screen is for. These are demo events, marked
 * as such — the real app starts genuinely empty and fills up as you use it.
 */
function seedEvents(userId: string): ActivityEvent[] {
  const history: [number, ActivityKind, string, FoodItem['category'], number, string, number][] = [
    // [daysAgo, kind, name, category, quantity, unit, price]
    [1, 'consumed', 'Onions', 'vegetables', 1, 'kg', 45],
    [2, 'consumed', 'Eggs', 'other', 12, 'pcs', 96],
    [3, 'discarded', 'Coriander', 'vegetables', 100, 'g', 20],
    [4, 'consumed', 'Chapati flour', 'grains', 5, 'kg', 250],
    [5, 'consumed', 'Tomatoes', 'vegetables', 500, 'g', 30],
    [6, 'discarded', 'Curd', 'dairy', 200, 'g', 25],
    [8, 'consumed', 'Milk', 'dairy', 1, 'L', 68],
    [9, 'consumed', 'Apples', 'fruits', 4, 'pcs', 160],
    [10, 'discarded', 'Spinach', 'vegetables', 250, 'g', 40],
    [11, 'consumed', 'Bread', 'grains', 1, 'loaf', 55],
    [13, 'consumed', 'Paneer', 'dairy', 200, 'g', 90],
    [14, 'discarded', 'Bananas', 'fruits', 3, 'pcs', 25],
    [15, 'consumed', 'Rice', 'grains', 2, 'kg', 180],
    [17, 'consumed', 'Curd', 'dairy', 400, 'g', 45],
    [18, 'discarded', 'Capsicum', 'vegetables', 200, 'g', 35],
    [20, 'consumed', 'Orange juice', 'beverages', 1, 'L', 130],
    [21, 'consumed', 'Frozen peas', 'frozen', 500, 'g', 110],
  ];

  return history.map(([daysAgo, kind, name, category, quantity, unit, price], i) => ({
    id: `e_seed_${i}`,
    userId,
    itemId: `seed_${i}`,
    name,
    category,
    quantity,
    unit,
    price,
    kind,
    at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  }));
}

async function hydrateEvents(userId: string): Promise<void> {
  if (eventsByUser.has(userId)) return;
  try {
    const raw = await AsyncStorage.getItem(eventsKey(userId));
    if (raw) {
      const saved = JSON.parse(raw) as ActivityEvent[];
      if (Array.isArray(saved)) {
        eventsByUser.set(userId, saved);
        return;
      }
    }
  } catch {
    // Unreadable storage just means the log starts from the seed history.
  }
  eventsByUser.set(userId, seedEvents(userId));
  void persistEvents(userId);
}

async function persistEvents(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(eventsKey(userId), JSON.stringify(eventsByUser.get(userId) ?? []));
  } catch {
    // Best effort — losing a log entry must never break the action itself.
  }
}

export const mockInventory = {
  /**
   * Drops the in-memory copy so the next read re-seeds.
   *
   * Clearing storage alone would not be enough: `hydrate` returns early when
   * the map already holds this user, so the old data would simply be written
   * straight back out.
   */
  clear(userId?: string): void {
    if (userId) {
      byUser.delete(userId);
      eventsByUser.delete(userId);
      seededAt.delete(userId);
      return;
    }
    byUser.clear();
    eventsByUser.clear();
    seededAt.clear();
  },

  async list(userId: string): Promise<FoodItem[]> {
    await hydrate(userId);
    await delay();
    return [...itemsFor(userId)];
  },

  async events(userId: string): Promise<ActivityEvent[]> {
    await hydrateEvents(userId);
    await delay(200);
    return [...(eventsByUser.get(userId) ?? [])];
  },

  async get(userId: string, id: string): Promise<FoodItem> {
    await delay(200);
    const found = itemsFor(userId).find((i) => i.id === id);
    if (!found) throw new HttpError('That item is no longer in your inventory.', 404);
    return { ...found };
  },

  async add(userId: string, input: Omit<FoodItem, 'id' | 'userId' | 'createdAt' | 'consumed'>): Promise<FoodItem> {
    await delay(500);
    const item: FoodItem = {
      ...input,
      id: `f_${Date.now()}`,
      userId,
      consumed: false,
      createdAt: new Date().toISOString(),
    };
    itemsFor(userId).unshift(item);
    void persist(userId);
    await hydrateEvents(userId);
    record(userId, item, 'added');
    return { ...item };
  },

  async update(userId: string, id: string, patch: Partial<FoodItem>): Promise<FoodItem> {
    await delay(350);
    const list = itemsFor(userId);
    const index = list.findIndex((i) => i.id === id);
    if (index === -1) throw new HttpError('That item is no longer in your inventory.', 404);

    const before = list[index];
    list[index] = { ...before, ...patch, id, userId };
    void persist(userId);

    // Marking something used is the single most important thing the log
    // records, so it is captured here rather than at the call site — every
    // route into it then counts the same way.
    if (patch.consumed === true && !before.consumed) {
      await hydrateEvents(userId);
      record(userId, list[index], 'consumed');
    } else if (patch.consumed === false && before.consumed) {
      await hydrateEvents(userId);
      unrecordConsumed(userId, id);
    }

    return { ...list[index] };
  },

  /**
   * `reason` decides how this shows up in the figures: 'discarded' is food
   * that went in the bin and counts as waste, 'removed' is a correction and
   * counts as neither.
   */
  async remove(
    userId: string,
    id: string,
    reason: 'discarded' | 'removed' = 'removed'
  ): Promise<{ id: string }> {
    await delay(300);
    const list = itemsFor(userId);
    const index = list.findIndex((i) => i.id === id);
    if (index === -1) throw new HttpError('That item is no longer in your inventory.', 404);

    const [gone] = list.splice(index, 1);
    void persist(userId);
    await hydrateEvents(userId);
    record(userId, gone, reason);

    return { id };
  },
};
