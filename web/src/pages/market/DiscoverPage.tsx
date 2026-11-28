import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { SearchIcon } from '../../components/icons';
import { ListingCard, usePosition, type Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { buttonClass } from '../../components/ui';
import { marketApi, MARKET_ENABLED, type NearbyListing } from '../../services/api/market';
import { DEFAULT_RADIUS, RADII, type LatLng, type Radius } from '../../utils/geo';
import { Avatar } from '../../components/SideNav';
import { businessApi, type PublicBusiness } from '../../services/api/business';
import { OpenStatus } from '../business/BusinessPage';

type Show = 'all' | 'donation' | 'sale';
type Sort = 'nearest' | 'endingSoon' | 'cheapest';
const SORTS: Sort[] = ['nearest', 'endingSoon', 'cheapest'];

/** Matches the food, the business or the area, ignoring case. */
const matches = (l: NearbyListing, q: string) => !q || [l.title, l.ownerName, l.area].some((x) => x.toLowerCase().includes(q));

export function DiscoverPage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const { center, state: where } = usePosition();
  const [radius, setRadius] = useState<Radius>(DEFAULT_RADIUS);
  const [show, setShow] = useState<Show>('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('nearest');
  const [query, setQuery] = useState('');
  const [load, setLoad] = useState<Loadable<NearbyListing[]>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<'food' | 'places'>(() => (new URLSearchParams(window.location.search).get('tab') === 'places' ? 'places' : 'food'));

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

  // Donations go only to NGOs: buyers see sales. Until we know who this is
  // (a fresh load restores the session), show nothing: a buyer must never
  // see, or tap, a donation that is not for them.
  const roleKnown = status === 'signedIn' && !!user;
  const isBuyer = user?.accountType === 'buyer';
  const q = query.trim().toLowerCase();
  const items =
    load.state === 'ready' && roleKnown
      ? load.data
          .filter((l) => (isBuyer ? l.kind === 'sale' : show === 'all' || l.kind === show))
          .filter((l) => !vegOnly || l.foodType === 'veg')
          .filter((l) => matches(l, q))
          .sort((a, b) =>
            sort === 'endingSoon'
              ? Date.parse(a.availableUntil) - Date.parse(b.availableUntil)
              : sort === 'cheapest'
                ? a.price - b.price || a.distanceKm - b.distanceKm
                : a.distanceKm - b.distanceKm,
          )
      : [];
  const nothingNear = load.state === 'ready' && roleKnown && load.data.length === 0;

  const chip = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-full border-2 px-4 text-caption font-bold whitespace-nowrap ${active ? 'border-primary bg-primary-soft text-primary-ink' : 'border-border bg-card text-text'}`;

  return (
    <Page
      width="wide"
      title={t('discover.title')}
      subtitle={where === 'here' ? t('discover.nearYou') : where === 'asking' ? t('discover.finding') : t('discover.fallback')}
    >
      <div role="tablist" aria-label={t('discover.title')} className="mb-4 grid max-w-sm grid-cols-2 gap-1 rounded-control bg-muted p-1">
        {(['food', 'places'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-11 rounded-[calc(var(--radius-control)-0.25rem)] px-3 font-semibold transition-colors ${tab === k ? 'bg-card text-text shadow-card' : 'text-text-2'}`}
          >
            {t(`business.search.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'places' ? (
        <Places center={center} where={where} radius={radius} setRadius={setRadius} chip={chip} />
      ) : (
        <>
          <div className="grid gap-3">
            <label className="relative block">
              <span className="sr-only">{t('discover.search')}</span>
              <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-text-2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('discover.search')}
                className="min-h-touch w-full rounded-full border border-border-strong bg-card py-2 pr-4 pl-12 text-text placeholder:text-text-2 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </label>
            {/* Phones: each row of choices scrolls sideways instead of wrapping. */}
            <div role="group" aria-label={t('discover.radius')} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {RADII.map((r) => (
                <button key={r} type="button" aria-pressed={radius === r} onClick={() => setRadius(r)} className={chip(radius === r)}>
                  {t('discover.km', { km: r })}
                </button>
              ))}
            </div>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              {roleKnown &&
                !isBuyer &&
                (['all', 'donation', 'sale'] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)} className={chip(show === s)}>
                    {t(`discover.show.${s}`)}
                  </button>
                ))}
              <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly((v) => !v)} className={chip(vegOnly)}>
                {t('discover.vegOnly')}
              </button>
            </div>
            <div role="group" aria-label={t('discover.sortLabel')} className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
              <span className="shrink-0 text-caption font-semibold text-text-2">{t('discover.sortLabel')}</span>
              {SORTS.map((s) => (
                <button key={s} type="button" aria-pressed={sort === s} onClick={() => setSort(s)} className={chip(sort === s)}>
                  {t(`discover.sort.${s}`)}
                </button>
              ))}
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
            {(load.state === 'loading' || where === 'asking' || !roleKnown) && (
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
            {load.state === 'ready' && roleKnown && items.length === 0 && (
              <p className="card p-4 text-text-2">
                {nothingNear || !q ? t('discover.empty', { km: radius }) : t('discover.noMatch', { query: query.trim() })}
              </p>
            )}
            {load.state === 'ready' && roleKnown && items.length > 0 && (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((l) => (
                  <li key={l.id}>
                    <ListingCard listing={l} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Page>
  );
}

/** Restaurants and other businesses nearby: search by name, area or city. */
function Places({
  center,
  where,
  radius,
  setRadius,
  chip,
}: {
  center: LatLng;
  where: 'asking' | 'here' | 'fallback';
  radius: Radius;
  setRadius: (r: Radius) => void;
  chip: (active: boolean) => string;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState('');
  const [load, setLoad] = useState<Loadable<PublicBusiness[]>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Ask the server after a short pause in typing, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), 300);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    if (where === 'asking') return;
    let alive = true;
    setLoad({ state: 'loading' });
    businessApi
      .search(center, radius, query)
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [center, radius, query, where, attempt]);

  return (
    <div className="grid gap-3">
      <label className="relative block">
        <span className="sr-only">{t('business.search.placeholder')}</span>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-text-2" />
        <input
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={t('business.search.placeholder')}
          maxLength={60}
          className="min-h-touch w-full rounded-full border border-border-strong bg-card py-2 pr-4 pl-12 text-text placeholder:text-text-2 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
      </label>
      <div role="group" aria-label={t('discover.radius')} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        {RADII.map((r) => (
          <button key={r} type="button" aria-pressed={radius === r} onClick={() => setRadius(r)} className={chip(radius === r)}>
            {t('discover.km', { km: r })}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {(load.state === 'loading' || where === 'asking') && (
          <p role="status" className="text-text-2">
            {t('business.search.loading')}
          </p>
        )}
        {load.state === 'failed' && (
          <div className="grid gap-3">
            <FormAlert>{t('business.search.failed')}</FormAlert>
            <button type="button" className={buttonClass.secondary} onClick={() => setAttempt((n) => n + 1)}>
              {t('admin.retry')}
            </button>
          </div>
        )}
        {load.state === 'ready' && load.data.length === 0 && (
          <p className="card p-4 text-text-2">{query ? t('business.search.noMatch', { query, km: radius }) : t('business.search.empty', { km: radius })}</p>
        )}
        {load.state === 'ready' && load.data.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {load.data.map((b) => (
              <li key={b.id}>
                <Link to={`/b/${b.id}`} className="card flex h-full items-start gap-3 p-4 transition hover:shadow-raised active:opacity-90">
                  <Avatar name={b.name} small />
                  <span className="grid min-w-0 gap-1">
                    <span className="truncate font-bold">{b.name}</span>
                    <span className="truncate text-caption text-text-2">
                      {[t(`business.types.${b.type}`), ...b.cuisines.slice(0, 2).map((c) => t(`business.cuisines.${c}`))].join(' · ')}
                    </span>
                    <span className="text-caption text-text-2">
                      {b.area}
                      {typeof b.distanceKm === 'number' ? ` · ${t('business.page.away', { km: b.distanceKm.toFixed(1) })}` : ''}
                    </span>
                    <OpenStatus business={b} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
