import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { FormAlert } from '../../components/Field';
import { AuthCard, linkClass } from '../auth/AuthCard';

/**
 * Support Annapurna with a UPI payment. The QR image is our own file
 * (`web/public/donate-qr.png`); until it is added the page says so instead
 * of showing a fake code.
 */
export function SupportPage() {
  const { t } = useTranslation();
  const [missing, setMissing] = useState(false);
  return (
    <AuthCard title={t('support.title')} intro={t('support.intro')}>
      <div className="grid justify-items-center gap-4 rounded-card border border-border bg-card p-5 text-center">
        {missing ? (
          <FormAlert tone="info">{t('support.qrMissing')}</FormAlert>
        ) : (
          <img src="/donate-qr.png" alt={t('support.qrAlt')} onError={() => setMissing(true)} className="w-64 max-w-full rounded-control bg-white p-2" />
        )}
        <p className="font-semibold">{t('support.scan')}</p>
        <p className="text-caption text-text-2">{t('support.note')}</p>
      </div>
      <p className="mt-5 text-center">
        <Link to="/pricing" className={linkClass}>
          {t('pricing.link')}
        </Link>
      </p>
    </AuthCard>
  );
}
