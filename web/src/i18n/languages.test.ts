import { describe, expect, it } from 'vitest';
import { pickLanguage } from './languages';

describe('pickLanguage', () => {
  it('uses the language chosen before', () => {
    expect(pickLanguage('hi', ['en-IN'])).toBe('hi');
  });

  it('ignores a saved language we no longer offer', () => {
    expect(pickLanguage('xx', ['hi-IN'])).toBe('hi');
  });

  it('matches the phone language by its base code', () => {
    expect(pickLanguage(null, ['hi-IN', 'en-IN'])).toBe('hi');
    expect(pickLanguage(null, ['EN-GB'])).toBe('en');
  });

  it('skips phone languages we do not offer yet', () => {
    expect(pickLanguage(null, ['ta-IN', 'hi-IN'])).toBe('hi');
  });

  it('falls back to English', () => {
    expect(pickLanguage(null, ['ta-IN'])).toBe('en');
    expect(pickLanguage(null, [])).toBe('en');
  });
});
