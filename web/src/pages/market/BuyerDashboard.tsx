import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { ClockIcon, MapPinIcon, SearchIcon } from '../../components/icons';
import { FoodMark, Price, useTimeLeft, usePosition, type Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { buttonClass } from '../../components/ui';
import { rupees } from '../../lib/fees';
import { alertsApi } from '../../services/api/push';
import { marketApi, type Claim, type Listing, type NearbyListing } from '../../services/api/market';
import { directionsUrl, type Radius } from '../../utils/geo';

/** How far the dashboard looks for deals: the widest radius anyone can choose. */
const DEAL_RADIUS: Radius = 14;
/** Cards in each strip; "See all" opens Find food. */
const STRIP = 8;

type Data = { claims: Claim[]; deals: NearbyListing[] };

/** What a buyer saved on collected orders, and how many servings that kept from the bin. Computed on read. */
export function buyerImpact(claims: Claim[]): { saved: number; servings: number; orders: number } {
  const collected = claims.filter((c) => c.status === 'collected');
  return {
    saved: collected.reduce((n, c) => n + Math.max(0, (c.originalTotal ?? c.total) - c.total), 0),
    servings: collected.reduce((n, c) => n + c.quantity, 0),
    orders: collected.length,
  };
}

/** Listings of one kind still open now: ending soonest first, and (sales) the biggest discounts. */
export function dealStrips(listings: NearbyListing[], kind: NearbyListing['kind'] = 'sale', now = Date.now()) {
  const open = listings.filter((l) => l.kind === kind && l.status === 'active' && l.remainingQuantity > 0 && Date.parse(l.pickupUntil) > now);
  const off = (l: NearbyListing) => (l.originalPrice ? 1 - l.price / l.originalPrice : 0);
  return {
    endingSoon: [...open].sort((a, b) => Date.parse(a.pickupUntil) - Date.parse(b.pickupUntil)).slice(0, STRIP),
    bestDeals: open
      .filter((l) => off(l) > 0)
      .sort((a, b) => off(b) - off(a) || a.distanceKm - b.distanceKm)
      .slice(0, STRIP),
  };
}

/**
 * The home of everyone who collects food (rule 5: one screen, per-role
 * config). Buyers: what they saved, pickups ready, deals ending soon and the
 * best discounts. NGOs: meals collected, pickups ready, donations near them
 * now and food for sale. Everything is computed from their orders and nearby
 * listings on read; nothing is stored.
 */
export function BuyerDashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const ngo = user?.accountType === 'ngo';
  const { center, state: where } = usePosition();
  const [load, setLoad] = useState<Loadable<Data>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [alertsOn, setAlertsOn] = useState<boolean | null>(null);
  const [params] = useSearchParams();
  // A household's own donations of packaged food (buyers only: NGOs collect, they don't post).
  const [myDonations, setMyDonations] = useState<Listing[]>([]);
  useEffect(() => {
    if (ngo) return;
    let alive = true;
    marketApi
      .mine()
      .then((items) => alive && setMyDonations(items.filter((l) => l.status === 'active' && Date.parse(l.availableUntil) > Date.now())))
      .catch(() => alive && setMyDonations([]));
    return () => {
      alive = false;
    };
  }, [ngo, attempt]);

  useEffect(() => {
    if (where === 'asking') return;
    let alive = true;
    setLoad({ state: 'loading' });
    Promise.all([marketApi.myClaims(), marketApi.nearby(center, DEAL_RADIUS)])
      .then(([claims, deals]) => alive && setLoad({ state: 'ready', data: { claims, deals } }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [center, where, attempt]);

  useEffect(() => {
    let alive = true;
    alertsApi
      .state()
      .then((s) => alive && setAlertsOn(s.status === 'on'))
      .catch(() => alive && setAlertsOn(null));
    return () => {
      alive = false;
    };
  }, []);

  const title = t('dashboard.hello', { name: user?.businessName || user?.name || '' });
  if (load.state === 'failed') {
    return (
      <Page width="wide" title={title}>
        <div className="grid gap-3">
          <FormAlert>{t('buyerHome.failed')}</FormAlert>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`${buttonClass.secondary} justify-self-start`}>
            {t('auth.account.retry')}
          </button>
        </div>
      </Page>
    );
  }

  const ready = load.state === 'ready';
  const claims = ready ? load.data.claims : [];
  const impact = buyerImpact(claims);
  const waiting = claims.filter((c) => c.status === 'reserved').sort((a, b) => Date.parse(a.pickupUntil) - Date.parse(b.pickupUntil));
  const deals = ready ? load.data.deals : [];
  const sales = dealStrips(deals, 'sale');
  const donations = dealStrips(deals, 'donation');

  return (
    <Page width="wide" title={title} subtitle={t(ngo ? 'ngoHome.subtitle' : 'buyerHome.subtitle')}>
      <div className="grid gap-8">
        {params.get('donated') && <FormAlert tone="info">{t('donate.posted')}</FormAlert>}
        {ngo && user?.verificationStatus !== 'verified' && (
          <FormAlert tone="info">
            {t(user?.verificationStatus === 'pending' ? 'ngoHome.beingChecked' : 'ngoHome.verifyFirst')}{' '}
            {user?.verificationStatus !== 'pending' && (
              <Link to="/get-verified" className="underline">
                {t('auth.account.getVerified')}
              </Link>
            )}
          </FormAlert>
        )}
        <Link
          to="/discover"
          className="flex min-h-touch items-center gap-3 rounded-full border border-border-strong bg-card px-4 text-text-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <SearchIcon className="size-5 shrink-0" />
          <span>{t('discover.search')}</span>
        </Link>

        <section aria-labelledby="saved-title" className="rounded-card bg-primary p-5 text-on-primary">
          <h2 id="saved-title" className="text-caption font-bold tracking-wide uppercase">
            {t(ngo ? 'ngoHome.collectedTitle' : 'buyerHome.savedTitle')}
          </h2>
          {!ready ? (
            <p role="status" className="mt-2">
              {t('discover.loading')}
            </p>
          ) : impact.orders === 0 ? (
            <p className="mt-2 text-title font-bold">{t(ngo ? 'ngoHome.collectedNone' : 'buyerHome.savedNone')}</p>
          ) : ngo ? (
            <>
              <p className="mt-1 text-display font-extrabold">{impact.servings}</p>
              <p className="mt-1 font-semibold">{t('ngoHome.collectedOn', { count: impact.orders })}</p>
            </>
          ) : (
            <>
              <p className="mt-1 text-display font-extrabold">{rupees(impact.saved)}</p>
              <p className="mt-1 font-semibold">{t('buyerHome.savedOn', { count: impact.orders, servings: impact.servings })}</p>
            </>
          )}
        </section>

        {!ngo && (
          <section aria-labelledby="donate-cta" className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 id="donate-cta" className="text-title font-bold">
                {t('donate.cta.title')}
              </h2>
              <p className="text-text-2">{t('donate.cta.body')}</p>
              {myDonations.length > 0 && (
                <p className="mt-2 text-caption font-semibold">
                  {t('donate.yourDonations')}:{' '}
                  {myDonations.map((l) => `${l.title} (${t('donate.itemsLeft', { count: l.remainingQuantity })})`).join(' · ')}
                </p>
              )}
            </div>
            <Link to="/donate" className={`${buttonClass.primary} shrink-0`}>
              {t('donate.cta.button')}
            </Link>
          </section>
        )}

        <section aria-labelledby="recipes-cta" className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 id="recipes-cta" className="text-title font-bold">
              {t('recipes.cta.title')}
            </h2>
            <p className="text-text-2">{t('recipes.cta.body')}</p>
          </div>
          <Link to="/recipes" className={`${buttonClass.secondary} shrink-0`}>
            {t('recipes.cta.button')}
          </Link>
        </section>

        {waiting.length > 0 && (
          <section aria-labelledby="ready-title" className="grid gap-3">
            <SectionHead id="ready-title" title={t('buyerHome.readyTitle')} to="/orders" link={t('buyerHome.allOrders')} />
            <div className="grid gap-3 lg:grid-cols-2">
              {waiting.map((c) => (
                <PickupCard key={c.id} claim={c} />
              ))}
            </div>
          </section>
        )}

        {ngo ? (
          <>
            <DealStrip id="donations-title" title={t('ngoHome.donationsNear')} items={donations.endingSoon} ready={ready} empty={t('ngoHome.noDonations')} />
            <DealStrip id="ending-title" title={t('ngoHome.salesNear')} items={sales.endingSoon} ready={ready} empty={t('buyerHome.noneNear')} />
          </>
        ) : (
          <>
            <DealStrip id="ending-title" title={t('buyerHome.endingSoon')} items={sales.endingSoon} ready={ready} empty={t('buyerHome.noneNear')} />
            {sales.bestDeals.length > 0 && <DealStrip id="deals-title" title={t('buyerHome.bestDeals')} items={sales.bestDeals} ready={ready} empty="" />}
          </>
        )}

        {alertsOn === false && (
          <section aria-labelledby="alerts-nudge" className="flex flex-wrap items-center justify-between gap-3 card p-4">
            <div className="min-w-0">
              <h2 id="alerts-nudge" className="font-bold">
                {t('buyerHome.alertsTitle')}
              </h2>
              <p className="text-caption text-text-2">{t('buyerHome.alertsBody')}</p>
            </div>
            <Link to="/account" className={buttonClass.secondary}>
              {t('buyerHome.alertsButton')}
            </Link>
          </section>
        )}
      </div>
    </Page>
  );
}

function SectionHead({ id, title, to, link }: { id: string; title: string; to: string; link: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-h2 font-bold">
        {title}
      </h2>
      <Link to={to} className="inline-flex min-h-touch items-center px-1 font-semibold text-primary-ink underline">
        {link}
      </Link>
    </div>
  );
}

function PickupCard({ claim }: { claim: Claim }) {
  const { t } = useTranslation();
  const left = useTimeLeft(claim.pickupUntil);
  return (
    <article className="grid gap-3 rounded-card border-2 border-primary bg-card p-4">
      <div className="flex gap-3">
        {claim.photo ? <img src={claim.photo} alt="" className="size-16 shrink-0 rounded-control bg-muted object-cover" /> : null}
        <div className="min-w-0">
          <h3 className="truncate font-bold">{claim.listingTitle}</h3>
          <p className="truncate text-caption text-text-2">{claim.ownerName}</p>
          <p className="mt-1 flex items-center gap-1 text-caption font-semibold">
            <ClockIcon className="size-4 shrink-0" />
            {t('buyerHome.pickupWithin', { time: left })}
          </p>
        </div>
        <div className="ml-auto shrink-0 text-right">
          <p className="text-caption text-text-2">{t('buyerHome.code')}</p>
          <p className="text-h2 font-extrabold tracking-widest">{claim.pickupCode}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <a href={directionsUrl(claim.location)} target="_blank" rel="noopener noreferrer" className={buttonClass.primary}>
          <MapPinIcon className="size-5" />
          {t('orders.directions')}
        </a>
        <Link to={`/orders?new=${claim.id}`} className={buttonClass.secondary}>
          {t('buyerHome.showCode')}
        </Link>
      </div>
    </article>
  );
}

function DealStrip({ id, title, items, ready, empty }: { id: string; title: string; items: NearbyListing[]; ready: boolean; empty: string }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <SectionHead id={id} title={title} to="/discover" link={t('buyerHome.seeAll')} />
      {!ready ? (
        <p role="status" className="text-text-2">
          {t('discover.loading')}
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-card border border-dashed border-border-strong p-4 text-text-2">{empty}</p>
      ) : (
        <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {items.map((l) => (
            <li key={l.id} className="w-60 shrink-0 snap-start">
              <DealCard listing={l} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DealCard({ listing }: { listing: NearbyListing }) {
  const { t } = useTranslation();
  const left = useTimeLeft(listing.pickupUntil);
  return (
    <Link to={`/listing/${listing.id}`} className="block h-full overflow-hidden card active:opacity-90">
      {listing.photos[0] ? (
        <img src={listing.photos[0]} alt="" className="aspect-[4/3] w-full bg-muted object-cover" loading="lazy" />
      ) : (
        <div className="aspect-[4/3] w-full bg-muted" />
      )}
      <div className="grid gap-1.5 p-3">
        <h3 className="truncate font-bold">{listing.title}</h3>
        <p className="truncate text-caption text-text-2">
          {listing.ownerName} · {t('market.kmAway', { km: listing.distanceKm.toFixed(1) })}
        </p>
        <Price price={listing.price} originalPrice={listing.originalPrice} per={listing} />
        <p className="flex items-center justify-between gap-2 text-caption font-semibold">
          <span className="flex min-w-0 items-center gap-1">
            <ClockIcon className="size-4 shrink-0" />
            <span className="truncate">{left}</span>
          </span>
          <FoodMark type={listing.foodType} />
        </p>
      </div>
    </Link>
  );
}
