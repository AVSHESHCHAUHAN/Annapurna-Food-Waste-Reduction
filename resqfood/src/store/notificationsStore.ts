import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NOTIFICATIONS_READ_KEY } from '../constants/storageKeys';

/**
 * Which notifications have been read.
 *
 * Only the read state is stored — the notifications themselves are worked out
 * from current data every time (see `utils/notifications.ts`). Ids stay
 * stable while the fact behind them does, so marking one read sticks until
 * something actually changes.
 */
type NotificationsState = {
  read: string[];
  hydrated: boolean;
  load: () => Promise<void>;
  markRead: (id: string) => void;
  markAllRead: (ids: string[]) => void;
  isRead: (id: string) => boolean;
};

/**
 * Old ids are pruned so the list cannot grow without limit. 200 is far more
 * than a person accumulates between opens, and dropping the oldest only ever
 * risks re-showing something long gone.
 */
const MAX_REMEMBERED = 200;

function persist(read: string[]): void {
  AsyncStorage.setItem(NOTIFICATIONS_READ_KEY, JSON.stringify(read)).catch(() => {
    // Worst case a notification shows up unread again. Not worth an error.
  });
}

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  read: [],
  hydrated: false,

  async load() {
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATIONS_READ_KEY);
      const saved = raw ? (JSON.parse(raw) as string[]) : [];
      set({ read: Array.isArray(saved) ? saved : [], hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },

  markRead(id) {
    if (get().read.includes(id)) return;
    const read = [id, ...get().read].slice(0, MAX_REMEMBERED);
    set({ read });
    persist(read);
  },

  markAllRead(ids) {
    const merged = [...new Set([...ids, ...get().read])].slice(0, MAX_REMEMBERED);
    set({ read: merged });
    persist(merged);
  },

  isRead: (id) => get().read.includes(id),
}));
