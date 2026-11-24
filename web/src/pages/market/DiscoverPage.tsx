import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { ListingCard, usePosition, type Loadable } from '../../components/market';
import { buttonClass } from '../../components/ui';
import { marketApi, MARKET_ENABLED, type NearbyListing } from '../../services/api/market';
import { DEFAULT_RADIUS, RADII, type Radius } from '../../utils/geo';

type Show = 'all' | 'donation' | 'sale';

export function DiscoverPage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const { center, state: where } = usePosition();
  const [radius, setRadius] = useState<Radius>(DEFAULT_RADIUS);
  const [show, setShow] = useState<Show>('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [load, setLoad] = useState<Loadable<NearbyListing[]>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (where === 'asking') return;
    let alive = true;
    setLoad({ state: 'loading' });
    marketApi
      .nearby(center, radius)
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [center, radius, where, attempt]);

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;

  // Donations go only to NGOs: buyers see sales.
  const isBuyer = user?.accountType === 'buyer';
  const items =
    load.state === 'ready'
      ? load.data.filter((l) => (isBuyer ? l.kind === 'sale' : show === 'all' || l.kind === show)).filter((l) => !vegOnly || l.foodType === 'veg')
      : [];

  const chip = (active: boolean) =>
    `inline-flex min-h-11 items-center rounded-full border-2 px-4 text-caption font-bold ${active ? 'border-primary bg-primary-soft text-primary-ink' : 'border-border bg-card text-text'}`;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-28">
      <h1 className="text-h1 font-extrabold">{t('discover.title')}</h1>
      <p className="mt-1 text-text-2">
        {where === 'here' ? t('discover.nearYou') : where === 'asking' ? t('discover.finding') : t('discover.fallback')}
      </p>

      <div className="mt-4 grid gap-3">
        <div role="group" aria-label={t('discover.radius')} className="flex flex-wrap gap-2">
          {RADII.map((r) => (
            <button key={r} type="button" aria-pressed={radius === r} onClick={() => setRadius(r)} className={chip(radius === r)}>
              {t('discover.km', { km: r })}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {!isBuyer &&
            (['all', 'donation', 'sale'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)} className={chip(show === s)}>
                {t(`discover.show.${s}`)}
              </button>
            ))}
          <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly((v) => !v)} className={chip(vegOnly)}>
            {t('discover.vegOnly')}
          </button>
        </div>
        {isBuyer && <p className="text-caption text-text-2">{t('discover.buyerNote')}</p>}
        {user?.accountType === 'ngo' && user.verificationStatus !== 'verified' && (
          <FormAlert tone="info">
            {t('discover.ngoUnverified')}{' '}
            <Link to="/get-verified" className="underline">
              {t('auth.account.getVerified')}
            </Link>
          </FormAlert>
        )}
      </div>

      <div className="mt-5">
        {(load.state === 'loading' || where === 'asking') && (
          <p role="status" className="text-text-2">
            {t('discover.loading')}
          </p>
        )}
        {load.state === 'failed' && (
          <div className="grid gap-3">
            <FormAlert>{t('discover.failed')}</FormAlert>
            <button type="button" className={buttonClass.secondary} onClick={() => setAttempt((n) => n + 1)}>
              {t('admin.retry')}
            </button>
          </div>
        )}
        {load.state === 'ready' && items.length === 0 && (
          <p className="rounded-card border border-border bg-card p-4 text-text-2">{t('discover.empty', { km: radius })}</p>
        )}
        {load.state === 'ready' && items.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2">
            {items.map((l) => (
              <li key={l.id}>
                <ListingCard listing={l} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
