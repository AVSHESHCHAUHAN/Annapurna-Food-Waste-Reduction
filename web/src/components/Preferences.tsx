import { useTranslation } from 'react-i18next';
import { rememberLanguage } from '../i18n';
import { DEFAULT_LANGUAGE, LANGUAGES, isSupported, type LanguageCode } from '../i18n/languages';
import { useTheme } from '../theme/context';
import type { ThemePreference } from '../theme/theme';

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

const option =
  'flex min-h-touch cursor-pointer items-center gap-3 rounded-control border-2 border-border bg-card px-4 py-2 has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';

/**
 * Language and light/dark, on the profile page (signed in or not).
 * Both apply at once and are remembered on this device.
 */
export function Preferences() {
  const { t, i18n } = useTranslation();
  const { preference, setPreference } = useTheme();
  const current: LanguageCode = isSupported(i18n.resolvedLanguage) ? i18n.resolvedLanguage : DEFAULT_LANGUAGE;

  const chooseLanguage = (code: LanguageCode) => {
    rememberLanguage(code);
    void i18n.changeLanguage(code);
  };

  return (
    <section aria-labelledby="settings-title" className="rounded-card border border-border bg-card p-4">
      <h2 id="settings-title" className="text-h2 font-bold">
        {t('settings.title')}
      </h2>

      <fieldset className="mt-4">
        {/* Named in every offered language: someone stuck in a language they
            cannot read must still find this. */}
        <legend className="font-semibold">
          {t('settings.language')}
          {LANGUAGES.filter((l) => l.code !== current).map((l) => (
            <span key={l.code} lang={l.code} className="font-normal text-text-2">
              {' · '}
              {t('settings.language', { lng: l.code })}
            </span>
          ))}
        </legend>
        <div className="mt-2 grid gap-2">
          {LANGUAGES.map((l) => (
            <label key={l.code} className={option}>
              <input
                type="radio"
                name="language"
                value={l.code}
                checked={current === l.code}
                onChange={() => chooseLanguage(l.code)}
                className="size-5 shrink-0 accent-primary"
              />
              <span lang={l.code} className="font-bold">
                {l.nativeName}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-5">
        <legend className="font-semibold">{t('settings.theme')}</legend>
        <div className="mt-2 grid gap-2">
          {THEMES.map((p) => (
            <label key={p} className={option}>
              <input
                type="radio"
                name="theme"
                value={p}
                checked={preference === p}
                onChange={() => setPreference(p)}
                className="size-5 shrink-0 accent-primary"
              />
              <span className="font-bold">{t(`settings.themes.${p}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
