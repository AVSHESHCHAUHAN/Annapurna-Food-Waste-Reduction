import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouteError } from 'react-router';
import { buttonClass } from '../components/ui';

/** Unexpected errors are logged in full and never shown (CLAUDE.md rule 7). */
export function RootError() {
  const { t } = useTranslation();
  const error = useRouteError();

  useEffect(() => {
    console.error('Unhandled error while rendering', error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 text-center">
      <h1 className="text-h2 font-bold">{t('error.title')}</h1>
      <p className="mt-2 text-text-2">{t('error.body')}</p>
      <button type="button" className={`${buttonClass.primary} mt-6`} onClick={() => window.location.reload()}>
        {t('error.reload')}
      </button>
    </div>
  );
}
