import { describe, expect, it } from 'vitest';
import { parsePreference, resolveTheme, toggled } from './theme';

describe('theme', () => {
  it('follows the phone when nothing valid is saved', () => {
    expect(parsePreference(null)).toBe('system');
    expect(parsePreference('blue')).toBe('system');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
  });

  it('a saved choice wins over the phone setting', () => {
    expect(resolveTheme(parsePreference('light'), true)).toBe('light');
    expect(resolveTheme(parsePreference('dark'), false)).toBe('dark');
  });

  it('toggles between the two themes', () => {
    expect(toggled('light')).toBe('dark');
    expect(toggled('dark')).toBe('light');
  });
});
