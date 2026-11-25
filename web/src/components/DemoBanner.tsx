import { useTranslation } from 'react-i18next';
import { ENV } from '../config/env';
import { DEMO_CODE } from '../services/api/demo';

/** Pull-request previews only: says plainly that nothing here is real. */
export function DemoBanner() {
  const { t } = useTranslation();
  if (!ENV.DEMO_MODE) return null;
  return (
    <p role="note" className="border-b border-border bg-warn-soft px-4 py-1.5 text-center text-caption font-semibold text-text">
      {t('auth.demoBanner', { code: DEMO_CODE })}
    </p>
  );
}
