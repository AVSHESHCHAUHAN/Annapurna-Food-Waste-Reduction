import { useTranslation } from 'react-i18next';
import { MIN_SALE_DISCOUNT, MIN_SALE_FEE, NO_DARPAN_FREE_DONATIONS, NO_DARPAN_PICKUP_FEE, rupees, SALE_COMMISSION, saleSplit } from '../../lib/fees';
import { Page } from '../../components/Page';

/** How Annapurna earns — the numbers come from lib/fees.ts, one place. */
export function PricingPage() {
  const { t } = useTranslation();
  const example = saleSplit(300);
  const rows = [
    { who: t('pricing.donorsWho'), what: t('pricing.donorsWhat') },
    { who: t('pricing.ngoWho'), what: t('pricing.ngoWhat') },
    { who: t('pricing.ngoNoDarpanWho'), what: t('pricing.ngoNoDarpanWhat', { free: NO_DARPAN_FREE_DONATIONS, fee: rupees(NO_DARPAN_PICKUP_FEE) }) },
    { who: t('pricing.buyersWho'), what: t('pricing.buyersWhat', { discount: Math.round(MIN_SALE_DISCOUNT * 100) }) },
    { who: t('pricing.sellersWho'), what: t('pricing.sellersWhat', { percent: Math.round(SALE_COMMISSION * 100), min: rupees(MIN_SALE_FEE) }) },
  ];
  return (
    <Page width="medium" title={t('pricing.title')} subtitle={t('pricing.intro')}>
      <dl className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.who} className="rounded-card border border-border bg-card p-4">
            <dt className="font-bold">{r.who}</dt>
            <dd className="mt-1 text-text-2">{r.what}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 rounded-card bg-primary-soft p-4 font-semibold text-primary-ink">
        {t('pricing.example', { total: rupees(300), fee: rupees(example.fee), payout: rupees(example.payout) })}
      </p>
      <p className="mt-3 text-caption text-text-2">{t('pricing.notYet')}</p>
    </Page>
  );
}
