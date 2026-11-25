import { createContext, useContext } from 'react';
import type { ResolvedTheme, ThemePreference } from './theme';

export type ThemeState = {
  /** What the screen shows now. */
  theme: ResolvedTheme;
  /** What the person chose in settings ('system' = same as the phone). */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

export const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext);
  if (!state) throw new Error('useTheme() used outside <ThemeProvider>');
  return state;
}
