/** Every theme in styles.css. Light and dark first; then the colour themes. */
export const THEMES = ['light', 'dark', 'ocean', 'saffron', 'royal', 'midnight'] as const;
export type ResolvedTheme = (typeof THEMES)[number];
/** What the person chose: a theme, or 'system' to follow the phone. */
export type ThemePreference = 'system' | ResolvedTheme;

export function isTheme(raw: string | null | undefined): raw is ResolvedTheme {
  return (THEMES as readonly string[]).includes(raw ?? '');
}

/** Anything unknown (or nothing saved, or 'system') means "follow the phone".
 *  The inline script in index.html reads it the same way (theme.test.ts). */
export function parsePreference(raw: string | null): ThemePreference {
  return isTheme(raw) ? raw : 'system';
}

/** Keep in step with the inline script in index.html. */
export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light';
  return preference;
}
