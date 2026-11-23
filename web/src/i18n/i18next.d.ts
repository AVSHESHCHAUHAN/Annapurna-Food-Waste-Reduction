import 'i18next';
import type en from './locales/en.json';

// Typed keys: `t('home.typo')` is a compile error, not a blank on screen.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
  }
}
