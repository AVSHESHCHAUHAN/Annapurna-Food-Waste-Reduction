import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/context';
import { monthLabel } from '../lib/impact';
import { impactApi, type Impact, type MyImpact } from '../services/api/impact';
import { BarChart } from './BarChart';
import { CheckBadgeIcon, HeartIcon, LeafIcon, ScaleIcon } from './icons';
import { buttonClass } from './ui';

type Load<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; data: T };

function useLoad<T>(fetcher: (() => Promise<T>) | null): [Load<T>, () => void] {
  const [load, setLoad] = useState<Load<T>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!fetcher) return;
    let alive = true;
    setLoad({ state: 'loading' });
    fetcher().then(
      (data) => alive && setLoad({ state: 'ready', data }),
      () => alive && setLoad({ state: 'failed' })
    );
    return () => {
      alive = false;
    };
  }, [fetcher, attempt]);
  return [load, useCallback(() => setAttempt((n) => n + 1), [])];
}

const platform = () => impactApi.platform();
const mine = () => impactApi.mine();

/**
 * The home page's live impact: every completed pickup on the platform, and
 * (signed in) the person's own. Counted on the server from handovers
 * confirmed with the pickup code; never typed in by anyone.
 */
export function ImpactStrip() {
  const { t, i18n } = useTranslation();
  const { status } = useAuth();
  const [load, retry] = useLoad<Impact>(platform);
  const [own] = useLoad<MyImpact>(status === 'signedIn' ? mine : null);
  const lang = i18n.resolvedLanguage ?? 'en';
  const num = (n: number) => n.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { maximumFractionDigits: 1 });

  return (
    <section aria-labelledby="impact-title" className="grid gap-4">
      <div>
        <h2 id="impact-title" className="text-h2 font-bold">
          {t('impact.title')}
        </h2>
        <p className="mt-1 text-text-2">{t('impact.subtitle')}</p>
      </div>

      {load.state === 'loading' && (
        <div aria-busy="true" className="grid gap-3">
          <p role="status" className="text-text-2">
            {t('impact.loading')}
          </p>
          <div aria-hidden="true" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-card bg-muted" />
            ))}
          </div>
        </div>
      )}

      {load.state === 'failed' && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-4">
          <p className="font-semibold">{t('impact.failed')}</p>
          <button type="button" onClick={retry} className={buttonClass.secondary}>
            {t('impact.retry')}
          </button>
        </div>
      )}

      {load.state === 'ready' && (
        <>
          {status === 'signedIn' && <Mine load={own} num={num} />}
          {load.data.pickups === 0 ? (
            <p className="rounded-card border border-border bg-card p-4 text-text-2">{t('impact.empty')}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat Icon={ScaleIcon} value={num(load.data.kgSaved)} label={t('impact.kg')} />
              <Stat Icon={HeartIcon} value={num(load.data.mealsServed)} label={t('impact.meals')} />
              <Stat Icon={LeafIcon} value={num(load.data.co2AvoidedKg)} label={t('impact.co2')} />
              <Stat
                Icon={CheckBadgeIcon}
                value={num(load.data.verifiedDonors + load.data.verifiedNgos)}
                label={t('impact.partners')}
                detail={`${t('impact.donors', { count: load.data.verifiedDonors })} · ${t('impact.ngos', { count: load.data.verifiedNgos })}`}
              />
            </ul>
          )}
          {load.data.pickups > 0 && (
            <BarChart
              id="impact-chart"
              title={t('impact.chartTitle')}
              summary={t('impact.chartSummary', { kg: num(load.data.byMonth.reduce((n, m) => n + m.kg, 0)) })}
              empty={t('impact.chartEmpty')}
              bars={load.data.byMonth.map((m) => {
                const label = monthLabel(m.month, lang);
                return { key: m.month, label, value: m.kg, srLabel: t('impact.chartBar', { month: label, kg: num(m.kg) }) };
              })}
            />
          )}
          <p className="text-caption text-text-2">{t('impact.method')}</p>
        </>
      )}
    </section>
  );
}

function Mine({ load, num }: { load: Load<MyImpact>; num: (n: number) => string }) {
  const { t } = useTranslation();
  if (load.state === 'loading') return null;
  if (load.state === 'failed') return <p className="text-caption text-text-2">{t('impact.mineFailed')}</p>;
  const me = load.data;
  return (
    <div className="rounded-card border-2 border-primary bg-primary-soft p-4 text-primary-ink">
      {me.pickups === 0 ? (
        <p className="font-semibold">{t('impact.mineNone')}</p>
      ) : (
        <>
          <p className="text-title font-bold">{t('impact.mine', { kg: num(me.kgThisMonth) })}</p>
          <p className="text-caption font-semibold">{t('impact.mineTotal', { kg: num(me.kgSaved), meals: num(me.mealsServed), co2: num(me.co2AvoidedKg) })}</p>
        </>
      )}
    </div>
  );
}

function Stat({ Icon, value, label, detail }: { Icon: ComponentType<{ className?: string }>; value: string; label: string; detail?: string }) {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-card border border-border bg-card p-4">
      <span aria-hidden="true" className="inline-flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary-ink">
        <Icon className="size-5" />
      </span>
      <span className="block break-words text-h2 font-extrabold">{value}</span>
      <span className="block text-caption text-text-2">
        {label}
        {detail && <span className="block">{detail}</span>}
      </span>
    </li>
  );
}
