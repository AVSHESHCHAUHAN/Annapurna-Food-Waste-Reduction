import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { container } from '../components/Page';
import { buttonClass } from '../components/ui';
import { rememberLanguage } from '../i18n';
import { DEFAULT_LANGUAGE, LANGUAGES, isSupported, type LanguageCode } from '../i18n/languages';

export function LanguagePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const current: LanguageCode = isSupported(i18n.resolvedLanguage) ? i18n.resolvedLanguage : DEFAULT_LANGUAGE;
  const from = (location.state as { from?: unknown } | null)?.from;
  const returnTo = typeof from === 'string' && from.startsWith('/') && from !== '/language' ? from : '/';

  // Picking a language switches the screen at once, so the person sees
  // straight away that they picked the right one.
  const choose = (code: LanguageCode) => void i18n.changeLanguage(code);

  const confirm = () => {
    rememberLanguage(current);
    navigate(returnTo, { replace: true });
  };

  return (
    <div className={`${container('narrow')} py-8 lg:py-12`}>
      {/* The question is asked in every offered language, not only the current one. */}
      <h1 lang={current} className="text-h1 font-extrabold">
        {t('language.title')}
      </h1>
      {LANGUAGES.filter((l) => l.code !== current).map((l) => (
        <p key={l.code} lang={l.code} className="mt-1 text-title text-text-2">
          {t('language.title', { lng: l.code })}
        </p>
      ))}

      <fieldset className="mt-6 grid gap-3">
        <legend className="sr-only">{t('language.title')}</legend>
        {LANGUAGES.map((l) => {
          const nameInCurrent = t(`language.names.${l.code}`);
          return (
            <label
              key={l.code}
              className="flex min-h-touch cursor-pointer items-center gap-4 rounded-card border-2 border-border bg-card p-4 has-[:checked]:border-primary"
            >
              <input
                type="radio"
                name="language"
                value={l.code}
                checked={current === l.code}
                onChange={() => choose(l.code)}
                className="size-5 shrink-0 accent-primary"
              />
              <span className="flex flex-col">
                <span lang={l.code} className="text-title font-bold">
                  {l.nativeName}
                </span>
                {nameInCurrent !== l.nativeName && <span className="text-caption text-text-2">{nameInCurrent}</span>}
              </span>
            </label>
          );
        })}
      </fieldset>

      <button type="button" onClick={confirm} className={`${buttonClass.primary} mt-6 w-full`}>
        {t('language.continue')}
      </button>
    </div>
  );
}
