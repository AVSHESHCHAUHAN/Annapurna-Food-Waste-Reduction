/**
 * Languages people can choose. A language is added here only after a native
 * speaker has reviewed its translation file (docs/SPEC.md §10).
 *
 * `nativeName` is written in the language's own script on purpose: someone
 * who cannot read English must still recognise their language in the list.
 */
export const LANGUAGES = [
  { code: 'en', nativeName: 'English', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', dir: 'ltr' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export function isSupported(code: string | null | undefined): code is LanguageCode {
  return LANGUAGES.some((language) => language.code === code);
}

/**
 * The language to start in: the one this person chose before, otherwise the
 * first of the phone's languages that we support ("hi-IN" counts as "hi"),
 * otherwise English.
 */
export function pickLanguage(saved: string | null, phoneLanguages: readonly string[]): LanguageCode {
  if (isSupported(saved)) return saved;
  for (const tag of phoneLanguages) {
    const base = tag.toLowerCase().split('-')[0];
    if (isSupported(base)) return base;
  }
  return DEFAULT_LANGUAGE;
}
