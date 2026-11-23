import en from './locales/en.json';
import hi from './locales/hi.json';
import type { LanguageCode } from './languages';

/** `satisfies` makes the build fail if an offered language has no file. */
export const resources = {
  en: { translation: en },
  hi: { translation: hi },
} satisfies Record<LanguageCode, { translation: unknown }>;
