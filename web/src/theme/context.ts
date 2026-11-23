import { createContext, useContext } from 'react';
import type { ResolvedTheme } from './theme';

export type ThemeState = { theme: ResolvedTheme; toggle: () => void };

export const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext);
  if (!state) throw new Error('useTheme() used outside <ThemeProvider>');
  return state;
}
