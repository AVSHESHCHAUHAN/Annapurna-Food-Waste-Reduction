import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { FormAlert } from '../../components/Field';
import { QrCode } from '../../components/market';
import { ENV } from '../../config/env';
import { LIVE_BANK, SAMPLE } from '../../config/donation';
import { rupees } from '../../lib/fees';
import { parseAmount } from '../../lib/support';
import { Page } from '../../components/Page';
import { linkClass } from '../auth/AuthCard';

/**
 * Support Annapurna by UPI or bank transfer.
 * Live site: our own QR file and the real bank details, or "coming soon".
 * Test site and staging: clearly marked sample details that cannot move money.
 */
export function SupportPage() {
  const { t } = useTranslation();
  const [qrMissing, setQrMissing] = useState(false);
  // Until the team's real details are in LIVE_BANK, every site shows the draft details as samples (decided 2026-12-02).
  const sample = ENV.SAMPLE_PAYMENTS || !LIVE_BANK;
  const [params] = useSearchParams();
  const chosen = parseAmount(params.get('amount'));

  const bank = sample
    ? { ...SAMPLE.bank, accountName: t('support.sample.accountName'), bankName: t('support.sample.bankName') }
    : LIVE_BANK;
  const nothingYet = !sample && qrMissing && !bank;

  return (
    <Page width="medium" title={t('support.title')} subtitle={t('support.intro')}>
      <div className="grid gap-4">
        {sample && (
          <p role="note" className="rounded-control border-2 border-warn bg-warn-soft p-3 text-center font-bold text-warn">
            {t('support.sample.badge')}
          </p>
        )}

        {chosen && !nothingYet && (
          <p role="status" className="rounded-control bg-primary-soft p-3 text-center font-semibold text-primary-ink">
            {t('support.chosen', { amount: rupees(chosen) })}
          </p>
        )}

        {nothingYet ? (
          <FormAlert tone="info">{t('support.qrMissing')}</FormAlert>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            <section aria-labelledby="upi-title" className="grid justify-items-center gap-3 card p-5 text-center">
              <h2 id="upi-title" className="text-title font-bold">
                {t('support.upiTitle')}
              </h2>
              {sample ? (
                <QrCode value={SAMPLE.qrText} label={t('support.sample.qrAlt')} />
              ) : qrMissing ? (
                <FormAlert tone="info">{t('support.qrMissing')}</FormAlert>
              ) : (
                <img
                  src="/donate-qr.png"
                  alt={t('support.qrAlt')}
                  onError={() => setQrMissing(true)}
                  className="w-64 max-w-full rounded-control bg-qr-bg p-2"
                />
              )}
              <p className="text-text-2">{t('support.scan')}</p>
            </section>

            {bank && (
              <section aria-labelledby="bank-title" className="card p-5">
                <h2 id="bank-title" className="text-title font-bold">
                  {t('support.bankTitle')}
                </h2>
                <dl className="mt-3 grid gap-3">
                  <Row label={t('support.bank.accountName')} value={bank.accountName} />
                  <Row label={t('support.bank.accountNumber')} value={bank.accountNumber} mono />
                  <Row label={t('support.bank.ifsc')} value={bank.ifsc} mono />
                  <Row label={t('support.bank.bankName')} value={bank.bankName} />
                  <Row label={t('support.bank.methods')} value={bank.methods.join(' · ')} />
                </dl>
              </section>
            )}
          </div>
        )}

        <p className="text-center text-caption text-text-2">{t('support.note')}</p>
        {sample && <p className="text-center text-caption text-text-2">{t('support.sample.note')}</p>}
        <p className="text-center">
          <Link to="/pricing" className={`${linkClass} inline-flex min-h-touch items-center`}>
            {t('pricing.link')}
          </Link>
        </p>
      </div>
    </Page>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border pb-2 last:border-b-0 last:pb-0">
      <dt className="text-text-2">{label}</dt>
      <dd className={`font-bold break-all ${mono ? 'tracking-wider tabular-nums' : ''}`}>{value}</dd>
    </div>
  );
}
