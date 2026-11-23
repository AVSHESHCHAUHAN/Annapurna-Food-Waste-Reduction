import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './languages';
import { resources } from './resources';

/** "a.b.c" for every string in a nested translation object. */
function keys(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  if (node === null || typeof node !== 'object') return [`${prefix} (not text)`];
  return Object.entries(node).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

function value(node: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[k] : undefined), node);
}

const english = resources.en.translation;
const englishKeys = keys(english).sort();

describe('translations', () => {
  it('every offered language has a translation file', () => {
    for (const { code } of LANGUAGES) {
      expect(resources[code], `missing translation file for ${code}`).toBeDefined();
    }
  });

  // English is the reference. A key missing in another language would show
  // English to someone who may not read it, so it fails here instead.
  for (const { code } of LANGUAGES.filter((l) => l.code !== 'en')) {
    it(`${code} has exactly the same keys as English`, () => {
      const theirs = keys(resources[code].translation).sort();
      expect(theirs.filter((k) => !englishKeys.includes(k)), `extra keys in ${code}`).toEqual([]);
      expect(englishKeys.filter((k) => !theirs.includes(k)), `keys missing in ${code}`).toEqual([]);
    });
  }

  it('no translation is empty', () => {
    for (const { code } of LANGUAGES) {
      const translation = resources[code].translation;
      for (const key of keys(translation)) {
        expect(String(value(translation, key)).trim(), `${code}: ${key} is empty`).not.toBe('');
      }
    }
  });

  it('every language names every offered language', () => {
    for (const { code } of LANGUAGES) {
      for (const other of LANGUAGES) {
        expect(value(resources[code].translation, `language.names.${other.code}`), `${code} lacks a name for ${other.code}`).toBeTypeOf('string');
      }
    }
  });
});
