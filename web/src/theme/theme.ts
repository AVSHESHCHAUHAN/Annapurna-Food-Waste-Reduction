/**
 * A theme is a palette in light or dark: data-theme="saffron-light", etc.
 * The person picks the palette and the mode (or "auto": follow the phone).
 * Keep in step with the inline script in index.html (tests/themes.test.ts).
 */
export const PALETTES = ['saffron', 'royal', 'teal', 'graphite'] as const;
export type Palette = (typeof PALETTES)[number];
export const MODES = ['system', 'light', 'dark'] as const;
export type Mode = (typeof MODES)[number];

export type ResolvedTheme = `${Palette}-${'light' | 'dark'}`;
export const THEMES: readonly ResolvedTheme[] = PALETTES.flatMap((p) => [`${p}-light`, `${p}-dark`] as const);

export type ThemePreference = { palette: Palette; mode: Mode };
export const DEFAULT_PREFERENCE: ThemePreference = { palette: 'saffron', mode: 'system' };

/** Choices saved by the app before palettes (one key, six themes), carried over to the nearest new one. */
const LEGACY: Record<string, ThemePreference> = {
  light: { palette: 'saffron', mode: 'light' },
  dark: { palette: 'saffron', mode: 'dark' },
  saffron: { palette: 'saffron', mode: 'light' },
  royal: { palette: 'royal', mode: 'light' },
  ocean: { palette: 'graphite', mode: 'light' },
  midnight: { palette: 'graphite', mode: 'dark' },
};

const isPalette = (raw: string | null): raw is Palette => (PALETTES as readonly string[]).includes(raw ?? '');
const isMode = (raw: string | null): raw is Mode => (MODES as readonly string[]).includes(raw ?? '');

/** What is saved on this device; anything unknown falls back to the default. */
export function parsePreference(palette: string | null, mode: string | null, legacy: string | null): ThemePreference {
  if (!isPalette(palette) && !isMode(mode) && legacy !== null && Object.hasOwn(LEGACY, legacy)) return LEGACY[legacy] as ThemePreference;
  return { palette: isPalette(palette) ? palette : DEFAULT_PREFERENCE.palette, mode: isMode(mode) ? mode : DEFAULT_PREFERENCE.mode };
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  const mode = preference.mode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preference.mode;
  return `${preference.palette}-${mode}`;
}

export const isDark = (theme: ResolvedTheme) => theme.endsWith('-dark');
