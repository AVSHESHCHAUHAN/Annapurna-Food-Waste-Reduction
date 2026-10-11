import React, { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colorsFor, ThemeColors, spacing, radius, typography, shadow } from '../constants/theme';
import { useAuthStore } from '../store/authStore';

export type ThemePreference = 'light' | 'dark' | 'system';

type ThemeContextValue = {
  colors: ThemeColors;
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  shadow: typeof shadow;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = 'resqfood.theme-preference';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();

  // The accent follows who is signed in: a restaurant and an NGO are doing
  // different jobs from a household and the app should not look identical
  // for all three. Read from the store rather than a prop, so the provider
  // can still sit above the auth gate.
  const accountType = useAuthStore((s) => s.user?.accountType) ?? 'consumer';
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  // Restore the saved choice on boot. Failures are non-fatal — we simply
  // fall back to following the OS setting.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setPreferenceState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setPreference = (pref: ThemePreference) => {
    setPreferenceState(pref);
    AsyncStorage.setItem(STORAGE_KEY, pref).catch(() => {});
  };

  const isDark = preference === 'system' ? systemScheme === 'dark' : preference === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: colorsFor(isDark ? 'dark' : 'light', accountType),
      isDark,
      preference,
      setPreference,
      spacing,
      radius,
      typography,
      shadow,
    }),
    [isDark, preference, accountType]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
