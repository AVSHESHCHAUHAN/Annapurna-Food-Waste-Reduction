import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { storage, STORAGE_KEYS } from '../lib/storage';
import { ThemeContext } from './context';
import { parsePreference, resolveTheme, type ThemePreference } from './theme';

const DARK_QUERY = '(prefers-color-scheme: dark)';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(() =>
    parsePreference(storage.get(STORAGE_KEYS.palette), storage.get(STORAGE_KEYS.mode), storage.get(STORAGE_KEYS.theme))
  );
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);

  // Follow the phone switching between light and dark while the app is open.
  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const theme = resolveTheme(preference, systemDark);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    // The phone's status bar takes this colour in the installed app.
    const background = getComputedStyle(root).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
  }, [theme]);

  const choose = useCallback((next: ThemePreference) => {
    storage.set(STORAGE_KEYS.palette, next.palette);
    storage.set(STORAGE_KEYS.mode, next.mode);
    setPreference(next);
  }, []);

  const value = useMemo(() => ({ theme, preference, setPreference: choose }), [theme, preference, choose]);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}
