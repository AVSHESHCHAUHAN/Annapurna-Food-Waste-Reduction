import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { storage, STORAGE_KEYS } from '../lib/storage';
import { DEFAULT_LANGUAGE, LANGUAGES, isSupported, pickLanguage, type LanguageCode } from './languages';
import { resources } from './resources';

/** Screen readers, spell-check and fonts all read `lang`; Urdu will need `dir`. */
function applyToDocument(code: string): void {
  const language = LANGUAGES.find((l) => l.code === code);
  document.documentElement.lang = code;
  document.documentElement.dir = language?.dir ?? 'ltr';
}

export async function initI18n(): Promise<void> {
  const phoneLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
  const lng = pickLanguage(storage.get(STORAGE_KEYS.language), phoneLanguages);

  i18n.on('languageChanged', applyToDocument);
  await i18n.use(initReactI18next).init({
    resources,
    lng,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: LANGUAGES.map((l) => l.code),
    // React already escapes text; escaping twice would show "&amp;".
    interpolation: { escapeValue: false },
  });
  applyToDocument(i18n.language);
}

/** False until this person has confirmed a language on the language screen. */
export function hasChosenLanguage(): boolean {
  return isSupported(storage.get(STORAGE_KEYS.language));
}

export function rememberLanguage(code: LanguageCode): void {
  storage.set(STORAGE_KEYS.language, code);
}
