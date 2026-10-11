import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SETTINGS_KEY } from '../constants/storageKeys';
import { DEFAULT_EXPIRY_LEAD_DAYS, setExpiryLeadDays } from '../utils/dates';
import { DEFAULT_RADIUS_KM } from '../utils/geo';

/**
 * User preferences.
 *
 * Every setting here changes something a screen actually does. A toggle that
 * only writes to storage and is never read again is worse than no toggle: it
 * tells the user they have control they do not have.
 */

export type NotificationPrefs = {
  /** Food approaching its date. */
  expiry: boolean;
  /** Someone requested food you listed, or your request was answered. */
  marketplace: boolean;
  /** New donations listed nearby. */
  donations: boolean;
};

export type Settings = {
  /** How many days ahead counts as "needs using". */
  expiryLeadDays: number;
  /** The radius Discover opens on. */
  searchRadiusKm: number;
  notifications: NotificationPrefs;
};

export const DEFAULT_SETTINGS: Settings = {
  expiryLeadDays: DEFAULT_EXPIRY_LEAD_DAYS,
  searchRadiusKm: DEFAULT_RADIUS_KM,
  notifications: { expiry: true, marketplace: true, donations: true },
};

type SettingsState = Settings & {
  hydrated: boolean;
  load: () => Promise<void>;
  setExpiryLead: (days: number) => void;
  setRadius: (km: number) => void;
  toggleNotification: (key: keyof NotificationPrefs) => void;
  resetAll: () => void;
};

function persist(settings: Settings): void {
  AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => {
    // A preference that fails to save is a nuisance, not a failure worth
    // interrupting anyone over — it applies for this session regardless.
  });
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,

  async load() {
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Settings>;
        const merged: Settings = {
          ...DEFAULT_SETTINGS,
          ...saved,
          // Spread separately so a settings file written by an older build,
          // missing a toggle added later, still gets that toggle's default.
          notifications: { ...DEFAULT_SETTINGS.notifications, ...saved.notifications },
        };
        setExpiryLeadDays(merged.expiryLeadDays);
        set({ ...merged, hydrated: true });
        return;
      }
    } catch {
      // Unreadable settings just mean the defaults apply.
    }
    setExpiryLeadDays(DEFAULT_SETTINGS.expiryLeadDays);
    set({ hydrated: true });
  },

  setExpiryLead(days) {
    // The date helpers read this directly, so it has to be pushed there too.
    setExpiryLeadDays(days);
    set({ expiryLeadDays: days });
    persist({ ...current(get()), expiryLeadDays: days });
  },

  setRadius(km) {
    set({ searchRadiusKm: km });
    persist({ ...current(get()), searchRadiusKm: km });
  },

  toggleNotification(key) {
    const notifications = { ...get().notifications, [key]: !get().notifications[key] };
    set({ notifications });
    persist({ ...current(get()), notifications });
  },

  resetAll() {
    setExpiryLeadDays(DEFAULT_SETTINGS.expiryLeadDays);
    set({ ...DEFAULT_SETTINGS });
    persist(DEFAULT_SETTINGS);
  },
}));

/** The persistable slice, without the store's own bookkeeping. */
function current(state: SettingsState): Settings {
  return {
    expiryLeadDays: state.expiryLeadDays,
    searchRadiusKm: state.searchRadiusKm,
    notifications: state.notifications,
  };
}
