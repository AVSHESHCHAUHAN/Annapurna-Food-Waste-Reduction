import { describe, expect, it } from 'vitest';
import { parsePreference, resolveTheme } from './theme';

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

  it('"Same as phone" is saved as system and follows the phone again', () => {
    expect(parsePreference('system')).toBe('system');
    expect(resolveTheme(parsePreference('system'), true)).toBe('dark');
  });
});
