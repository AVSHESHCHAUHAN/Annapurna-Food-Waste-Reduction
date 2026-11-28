import { describe, expect, it } from 'vitest';
import { parsePreference, resolveTheme } from './theme';

describe('theme', () => {
  it('new visitors get saffron, following the phone', () => {
    expect(parsePreference(null, null, null)).toEqual({ palette: 'saffron', mode: 'system' });
    expect(resolveTheme(parsePreference(null, null, null), true)).toBe('saffron-dark');
    expect(resolveTheme(parsePreference(null, null, null), false)).toBe('saffron-light');
  });

  it('a saved palette and mode win over the phone; nonsense falls back', () => {
    expect(resolveTheme(parsePreference('royal', 'light', null), true)).toBe('royal-light');
    expect(resolveTheme(parsePreference('teal', 'dark', null), false)).toBe('teal-dark');
    expect(resolveTheme(parsePreference('blue', 'dim', null), true)).toBe('saffron-dark');
    expect(resolveTheme(parsePreference('graphite', null, null), false)).toBe('graphite-light');
  });

  it('a choice from before palettes is carried over, once, to the nearest new theme', () => {
    expect(parsePreference(null, null, 'royal')).toEqual({ palette: 'royal', mode: 'light' });
    expect(parsePreference(null, null, 'midnight')).toEqual({ palette: 'graphite', mode: 'dark' });
    expect(parsePreference(null, null, 'dark')).toEqual({ palette: 'saffron', mode: 'dark' });
    // A new choice wins over the old key.
    expect(parsePreference('teal', 'light', 'royal')).toEqual({ palette: 'teal', mode: 'light' });
    // Object keys are not themes.
    expect(parsePreference(null, null, 'constructor')).toEqual({ palette: 'saffron', mode: 'system' });
  });
});
