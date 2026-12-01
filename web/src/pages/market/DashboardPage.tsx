import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { Page } from '../../components/Page';
import { ClockIcon } from '../../components/icons';
import { Badge, KindBadge, Price, useAmount, useTimeLeft, type Loadable } from '../../components/market';
import { buttonClass } from '../../components/ui';
import { rupees, saleSplit } from '../../lib/fees';
import { businessApi } from '../../services/api/business';
import { marketApi, MARKET_ENABLED, type Claim, type Listing } from '../../services/api/market';
import { BuyerDashboard } from './BuyerDashboard';

/** One address, /dashboard, for everyone: each role gets its own home. */
export function DashboardPage() {
  const { status, user } = useAuth();
  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;
  if (user?.accountType === 'buyer' || user?.accountType === 'ngo') return <BuyerDashboard />;
  return <BusinessDashboard />;
}

/**
 * A business's home: what it has saved, who is coming, and what is live.
 * Laid out like a food-app dashboard; everything is computed from the
 * listings and claims on read (rule 3), nothing is stored.
 */
function BusinessDashboard() {
  const { t } = useTranslation();
  const amount = useAmount();
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  const [load, setLoad] = useState<Loadable<{ listings: Listing[]; claims: Claim[] }>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // Null until known: the nudge shows only once we know there is no profile.
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);

  useEffect(() => {
    if (status !== 'signedIn') return;
    let alive = true;
    businessApi
      .own()
      .then((p) => alive && setHasProfile(!!p))
      .catch(() => alive && setHasProfile(true)); // unknown: don't nag
    return () => {
      alive = false;
    };
  }, [status]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    let alive = true;
    Promise.all([marketApi.mine(), marketApi.incoming()])
      .then(([listings, claims]) => alive && setLoad({ state: 'ready', data: { listings, claims } }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [status, attempt]);

  const ready = load.state === 'ready';
  const data = ready ? load.data : { listings: [], claims: [] };
  const collected = data.claims.filter((c) => c.status === 'collected');
  const saved = collected.reduce((n, c) => n + c.quantity, 0);
  const sold = collected.filter((c) => c.kind === 'sale');
  const salesTotal = sold.reduce((n, c) => n + c.total, 0);
  const payout = sold.reduce((n, c) => n + saleSplit(c.total).payout, 0);
  const waiting = data.claims.filter((c) => c.status === 'reserved').sort((a, b) => Date.parse(a.pickupUntil) - Date.parse(b.pickupUntil));
  const now = Date.now();
  const live = data.listings.filter((l) => l.status === 'active' && Date.parse(l.availableUntil) > now);
  const earlier = data.listings.filter((l) => !live.includes(l));

  return (
    <Page width="wide" title={t('dashboard.hello', { name: user?.businessName || user?.name || '' })} subtitle={t('dashboard.subtitle')}>
      <div className="mb-5 grid gap-3 empty:hidden">
        {params.get('posted') && <FormAlert tone="info">{t('dashboard.posted')}</FormAlert>}
        {hasProfile === false && (
          <section aria-labelledby="profile-nudge" className="flex flex-col gap-3 rounded-card border-2 border-primary bg-primary-soft p-4 text-primary-ink sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="profile-nudge" className="font-bold">
                {t('business.profile.missingTitle')}
              </h2>
              <p className="text-caption">{t('business.profile.missingBody')}</p>
            </div>
            <Link to="/business/profile" className={`${buttonClass.primary} shrink-0`}>
              {t('business.profile.link')}
            </Link>
          </section>
        )}
        {user && user.verificationStatus !== 'verified' && (
          <FormAlert tone="info">
            {t('post.verifyFirst')}{' '}
            <Link to="/get-verified" className="underline">
              {t('auth.account.getVerified')}
            </Link>
          </FormAlert>
        )}
        {load.state === 'failed' && (
          <>
            <FormAlert>{t('dashboard.failed')}</FormAlert>
            <button type="button" className={buttonClass.secondary} onClick={() => setAttempt((n) => n + 1)}>
              {t('admin.retry')}
            </button>
          </>
        )}
      </div>

      {/* Phone: one column in this order. Laptop: pickups on the right.
          Failed is its own state (rule 9): only the error and "Try again". */}
      {load.state !== 'failed' && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <section aria-labelledby="impact-title" className="blend rounded-card p-5 text-on-hero lg:col-start-1">
            <h2 id="impact-title" className="text-caption font-semibold text-on-hero-muted">
              {t('dashboard.impactTitle')}
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-4 sm:grid-cols-[1.4fr_1fr_1fr] sm:items-end">
              <Figure big value={ready ? String(saved) : '…'} label={t('dashboard.saved')} />
              <Figure value={ready ? rupees(payout) : '…'} label={t('dashboard.earnedAfterFees')} />
              <Figure value={ready ? String(live.length) : '…'} label={t('dashboard.liveCount')} />
            </div>
            {salesTotal > 0 && (
              <p className="mt-3 text-caption text-on-hero-muted">{t('dashboard.feeNote', { total: rupees(salesTotal), payout: rupees(payout) })}</p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 lg:hidden">
              <Link to="/post" className="inline-flex min-h-touch items-center justify-center rounded-control bg-on-hero px-4 font-bold text-hero active:opacity-80">
                {t('nav.post')}
              </Link>
              <Link
                to="/orders"
                className="inline-flex min-h-touch items-center justify-center rounded-control border-2 border-on-hero-muted/60 px-4 font-bold text-on-hero active:opacity-80"
              >
                {t('dashboard.pickups', { count: waiting.length })}
              </Link>
            </div>
          </section>

          <aside aria-labelledby="pickups-title" className="card p-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-3 lg:row-start-1">
            <div className="flex items-center justify-between gap-3">
              <h2 id="pickups-title" className="text-title font-bold">
                {t('dashboard.pickupsTitle')}
              </h2>
              {ready && <Badge tone={waiting.length ? 'warn' : 'neutral'}>{waiting.length}</Badge>}
            </div>
            {load.state === 'loading' && (
              <p role="status" className="mt-3 text-text-2">
                {t('discover.loading')}
              </p>
            )}
            {ready && waiting.length === 0 && <p className="mt-3 text-text-2">{t('dashboard.noPickups')}</p>}
            {waiting.length > 0 && (
              <ul className="mt-3 grid gap-3">
                {waiting.map((c) => (
                  <Pickup key={c.id} claim={c} />
                ))}
              </ul>
            )}
            <Link to="/orders" className={`${buttonClass.secondary} mt-4 w-full`}>
              {t('dashboard.openPickups')}
            </Link>
          </aside>

          {ready && <WeekChart claims={data.claims} />}

          <section aria-labelledby="live-title" className="min-w-0 lg:col-start-1">
            <h2 id="live-title" className="text-h2 font-bold">
              {t('dashboard.liveNow')}
            </h2>
            {load.state === 'loading' && (
              <p role="status" className="mt-2 text-text-2">
                {t('discover.loading')}
              </p>
            )}
            {ready && live.length === 0 && (
              <div className="mt-3 grid gap-3 rounded-card border border-dashed border-border-strong p-5 text-center">
                <p className="text-text-2">{data.listings.length ? t('dashboard.noLive') : t('dashboard.noListings')}</p>
                <Link to="/post" className={buttonClass.primary}>
                  {t('nav.post')}
                </Link>
              </div>
            )}
            {live.length > 0 && (
              // Phone: swipe sideways (the next card peeks in). Wider: a grid.
              <ul className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] sm:overflow-visible sm:px-0">
                {live.map((l) => (
                  <li key={l.id} className={`${live.length === 1 ? 'w-full' : 'w-4/5'} shrink-0 snap-start sm:w-auto`}>
                    <LiveCard listing={l} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {earlier.length > 0 && (
            <section aria-labelledby="earlier-title" className="lg:col-start-1">
              <h2 id="earlier-title" className="text-h2 font-bold">
                {t('dashboard.earlier')}
              </h2>
              <ul className="mt-3 grid gap-2">
                {earlier.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 card p-3">
                    <img src={l.photos[0]} alt="" loading="lazy" className="size-12 shrink-0 rounded-control bg-muted object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{l.title}</p>
                      <p className="text-caption text-text-2">{t('dashboard.leftOf', { amount: amount(l, l.remainingQuantity), total: l.quantity })}</p>
                    </div>
                    <Badge tone="neutral">{t(`dashboard.status.${l.status}`)}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}

/** Servings picked up on each of the last 7 days (today last), from collected claims. Computed on read. */
export function lastSevenDays(claims: Claim[], now = new Date()): { day: Date; servings: number }[] {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = start(now);
  const days = Array.from({ length: 7 }, (_, i) => ({ day: new Date(today - (6 - i) * 86_400_000), servings: 0 }));
  for (const c of claims) {
    if (c.status !== 'collected' || !c.collectedAt) continue;
    const index = 6 - Math.round((today - start(new Date(c.collectedAt))) / 86_400_000);
    const slot = days[index];
    if (slot) slot.servings += c.quantity;
  }
  return days;
}

function WeekChart({ claims }: { claims: Claim[] }) {
  const { t, i18n } = useTranslation();
  const days = lastSevenDays(claims);
  const total = days.reduce((n, d) => n + d.servings, 0);
  const most = Math.max(1, ...days.map((d) => d.servings));
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short' });
  return (
    <section aria-labelledby="week-title" className="min-w-0 card p-4 lg:col-start-1">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week-title" className="text-title font-bold">
          {t('dashboard.weekTitle')}
        </h2>
        <p className="text-caption font-semibold text-text-2">{t('dashboard.weekTotal', { count: total })}</p>
      </div>
      {total === 0 ? (
        <p className="mt-3 text-text-2">{t('dashboard.weekEmpty')}</p>
      ) : (
        <ol className="mt-4 grid h-40 grid-cols-7 items-end gap-2">
          {days.map(({ day, servings }) => (
            <li key={day.toISOString()} className="flex h-full min-w-0 flex-col items-center justify-end gap-1">
              <span className="text-caption font-bold">{servings || ''}</span>
              <span
                aria-hidden="true"
                className={`w-full rounded-t-control ${servings ? 'bg-primary' : 'bg-muted'}`}
                // Data, not design: each bar's height is its share of the busiest day.
                style={{ height: `${Math.max(4, (servings / most) * 100)}%` }}
              />
              <span className="sr-only">{t('dashboard.weekDay', { day: weekday.format(day), count: servings })}</span>
              <span aria-hidden="true" className="truncate text-caption text-text-2">
                {weekday.format(day)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Figure({ value, label, big = false }: { value: string; label: string; big?: boolean }) {
  return (
    <p className={`grid ${big ? 'col-span-2 sm:col-span-1' : ''}`}>
      <span className={`font-extrabold ${big ? 'text-display' : 'text-h1'}`}>{value}</span>
      <span className="text-caption text-on-hero-muted">{label}</span>
    </p>
  );
}

/** A live listing: photo first, then how much is left and how long it stays safe. */
function LiveCard({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const amount = useAmount();
  const left = useTimeLeft(listing.availableUntil); // also re-draws the time bar every minute
  const total = Date.parse(listing.availableUntil) - Date.parse(listing.createdAt);
  const timeShare = total > 0 ? (Date.parse(listing.availableUntil) - Date.now()) / total : 0;
  return (
    <article className="h-full overflow-hidden card">
      <div className="relative">
        <img src={listing.photos[0]} alt="" loading="lazy" className="aspect-[4/3] w-full bg-muted object-cover" />
        <div className="absolute top-3 left-3">
          <KindBadge kind={listing.kind} />
        </div>
      </div>
      <div className="grid gap-3 p-4">
        <div>
          <h3 className="text-title font-bold">{listing.title}</h3>
          <Price price={listing.price} originalPrice={listing.originalPrice} per={listing} />
        </div>
        <Bar share={listing.remainingQuantity / Math.max(1, listing.quantity)} label={t('dashboard.leftOf', { amount: amount(listing, listing.remainingQuantity), total: listing.quantity })} />
        <Bar share={timeShare} label={t('market.safeFor', { time: left })} tone={timeShare < 0.25 ? 'urgent' : 'primary'} />
      </div>
    </article>
  );
}

/** A thin progress bar; the words next to it say the same, so the bar itself is decoration. */
function Bar({ share, label, tone = 'primary' }: { share: number; label: string; tone?: 'primary' | 'urgent' }) {
  const percent = Math.round(Math.min(1, Math.max(0, share)) * 100);
  return (
    <div>
      <p className="text-caption font-semibold text-text-2">{label}</p>
      <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
        <div className={`h-full rounded-full ${tone === 'urgent' ? 'bg-urgent' : 'bg-primary'}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Someone coming to collect: who, how much, by when. */
function Pickup({ claim }: { claim: Claim }) {
  const { t, i18n } = useTranslation();
  const amount = useAmount();
  const by = new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' }).format(
    new Date(claim.pickupUntil)
  );
  return (
    <li className="flex items-center gap-3 border-b border-border pb-3 last:border-b-0 last:pb-0">
      {claim.photo ? (
        <img src={claim.photo} alt="" loading="lazy" className="size-12 shrink-0 rounded-control bg-muted object-cover" />
      ) : (
        <span aria-hidden="true" className="size-12 shrink-0 rounded-control bg-muted" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{claim.claimantName}</p>
        <p className="truncate text-caption text-text-2">
          {amount(claim, claim.quantity)} · {claim.listingTitle}
        </p>
        <p className="flex items-center gap-1 text-caption font-semibold text-warn">
          <ClockIcon className="size-4" />
          {t('dashboard.pickupBy', { time: by })}
        </p>
      </div>
      <span className="font-bold">{claim.total > 0 ? rupees(claim.total) : t('market.free')}</span>
    </li>
  );
}
