import { useTranslation } from 'react-i18next';
import { rememberLanguage } from '../i18n';
import { DEFAULT_LANGUAGE, LANGUAGES, isSupported, type LanguageCode } from '../i18n/languages';
import { useTheme } from '../theme/context';
import { MODES, PALETTES, type Palette } from '../theme/theme';
import { CheckIcon } from './icons';

/** A segment of a two- or three-way switch (a styled radio). */
const segment =
  'flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-[calc(var(--radius-control)-0.25rem)] px-3 text-center font-semibold text-text-2 transition-colors has-[:checked]:bg-card has-[:checked]:text-text has-[:checked]:shadow-card has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary';

/**
 * Language, colour and light/dark, on the profile page (signed in or not).
 * All apply at once and are remembered on this device.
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
    <section aria-labelledby="settings-title" className="card grid gap-5 p-4 sm:p-5">
      <h2 id="settings-title" className="text-h2 font-bold">
        {t('settings.title')}
      </h2>

      <fieldset className="min-w-0">
        {/* Named in every offered language: someone stuck in a language they
            cannot read must still find this. */}
        <legend className="mb-2 font-semibold">
          {t('settings.language')}
          {LANGUAGES.filter((l) => l.code !== current).map((l) => (
            <span key={l.code} lang={l.code} className="font-normal text-text-2">
              {' · '}
              {t('settings.language', { lng: l.code })}
            </span>
          ))}
        </legend>
        <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-control bg-muted p-1">
          {LANGUAGES.map((l) => (
            <label key={l.code} className={segment}>
              <input type="radio" name="language" value={l.code} checked={current === l.code} onChange={() => chooseLanguage(l.code)} className="sr-only" />
              <span lang={l.code}>{l.nativeName}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">{t('settings.colour')}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {PALETTES.map((p) => (
            <label key={p} className="group flex min-w-14 cursor-pointer flex-col items-center gap-1 text-caption font-semibold text-text-2 has-[:checked]:text-text">
              <input type="radio" name="palette" value={p} checked={preference.palette === p} onChange={() => setPreference({ ...preference, palette: p })} className="peer sr-only" />
              <Swatch palette={p} />
              {t(`settings.palettes.${p}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">{t('settings.mode')}</legend>
        <div className="grid grid-cols-3 gap-1 rounded-control bg-muted p-1">
          {MODES.map((m) => (
            <label key={m} className={segment}>
              <input type="radio" name="mode" value={m} checked={preference.mode === m} onChange={() => setPreference({ ...preference, mode: m })} className="sr-only" />
              {t(`settings.modes.${m}`)}
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}

/**
 * A palette's colour, as a dot. It carries its own data-theme, so it shows
 * that palette's colours whatever theme is on (no colour written here, rule 1).
 */
function Swatch({ palette }: { palette: Palette }) {
  return (
    // The ring and its gap use the page's colours; only the dot inside shows the palette.
    <span className="inline-flex rounded-full p-0.5 ring-1 ring-border transition peer-checked:ring-2 peer-checked:ring-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
      <span aria-hidden="true" data-theme={`${palette}-light`} className="relative inline-flex size-10 items-center justify-center overflow-hidden rounded-full bg-primary">
        <span className="absolute inset-y-0 right-0 w-1/2 bg-hero" />
        <CheckIcon className="relative hidden size-5 text-on-primary group-has-[:checked]:block" />
      </span>
    </span>
  );
}
