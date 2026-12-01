import qrcode from 'qrcode-generator';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { rupees } from '../lib/fees';
import { isSized, sizeLabel, type SIZE_LIMITS } from '../lib/units';
import { CheckBadgeIcon } from './icons';
import { freshness, tickEvery, timeLeft } from '../lib/listingRules';
import type { FoodType, ListingKind, NearbyListing } from '../services/api/market';
import { DEFAULT_CENTER, type LatLng } from '../utils/geo';

/** A small coloured label. Colours are theme tokens (rule 1). */
export function Badge({ tone, children }: { tone: 'primary' | 'donate' | 'sale' | 'urgent' | 'warn' | 'neutral'; children: ReactNode }) {
  const classes = {
    primary: 'bg-primary-soft text-primary-ink',
    donate: 'bg-donate-soft text-donate',
    sale: 'bg-sale-soft text-sale',
    urgent: 'bg-urgent-soft text-urgent',
    warn: 'bg-warn-soft text-warn',
    neutral: 'bg-muted text-text-2',
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-caption font-bold ${classes}`}>{children}</span>;
}

/** The Indian veg / non-veg mark: a square with a dot. */
export function FoodMark({ type }: { type: FoodType }) {
  const { t } = useTranslation();
  const colour = type === 'veg' ? 'border-veg text-veg' : type === 'egg' ? 'border-warn text-warn' : 'border-nonveg text-nonveg';
  return (
    <span className="inline-flex items-center gap-1 text-caption font-semibold" title={t(`market.food.${type}`)}>
      <span aria-hidden="true" className={`inline-flex size-4 items-center justify-center rounded-[3px] border-2 ${colour}`}>
        <span className="size-1.5 rounded-full bg-current" />
      </span>
      {t(`market.food.${type}`)}
    </span>
  );
}

export function KindBadge({ kind }: { kind: ListingKind }) {
  const { t } = useTranslation();
  return <Badge tone={kind === 'donation' ? 'donate' : 'sale'}>{t(`market.kind.${kind}`)}</Badge>;
}

/** "Safe for 3 h 20 min" — computed from availableUntil every time (rule 3). */
export function useTimeLeft(untilIso: string): string {
  const { t } = useTranslation();
  const { hours, minutes, seconds, ms } = timeLeft(untilIso);
  // A live countdown: every second in the last hour, every 30 s before that.
  const every = tickEvery(ms);
  const [, tick] = useState(0);
  useEffect(() => {
    if (ms <= 0) return;
    const timer = setInterval(() => tick((n) => n + 1), every);
    return () => clearInterval(timer);
  }, [every, ms <= 0]);
  if (ms <= 0) return t('market.time.over');
  if (hours === 0) return t('market.time.minutesSeconds', { minutes, seconds: String(seconds).padStart(2, '0') });
  if (minutes === 0) return t('market.time.hours', { hours });
  return t('market.time.hoursMinutes', { hours, minutes });
}

export function FreshnessBadge({ until }: { until: string }) {
  const { t } = useTranslation();
  const left = useTimeLeft(until);
  const state = freshness(until);
  const tone = state === 'urgent' || state === 'expired' ? 'urgent' : state === 'soon' ? 'warn' : 'neutral';
  return <Badge tone={tone}>{t('market.safeFor', { time: left })}</Badge>;
}

export function Price({ price, originalPrice, per }: { price: number; originalPrice?: number; per?: Portioned }) {
  const { t } = useTranslation();
  const perLabel = usePer();
  if (price === 0) return <span className="font-bold text-donate">{t('market.free')}</span>;
  const off = originalPrice ? Math.round((1 - price / originalPrice) * 100) : 0;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-2">
      <span className="text-title font-extrabold">
        {rupees(price)}
        {per && <span className="text-caption font-semibold text-text-2"> / {perLabel(per)}</span>}
      </span>
      {originalPrice ? <span className="text-caption text-text-2 line-through">{rupees(originalPrice)}</span> : null}
      {off > 0 ? <span className="text-caption font-bold text-sale">{t('market.off', { percent: off })}</span> : null}
    </span>
  );
}

export function ListingCard({ listing }: { listing: NearbyListing }) {
  const { t } = useTranslation();
  const leftLabel = useLeftLabel();
  return (
    <Link to={`/listing/${listing.id}`} className="relative block overflow-hidden card active:opacity-90">
      <div className="relative">
        <img src={listing.photos[0]} alt="" className="aspect-[4/3] w-full bg-muted object-cover" loading="lazy" />
        {listing.offer && <OfferBadge offer={listing.offer} className="absolute top-3 left-3" />}
      </div>
      <div className="grid gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <KindBadge kind={listing.kind} />
          {listing.ownerType === 'buyer' && <Badge tone="primary">{t('donate.fromHome')}</Badge>}
          {isPacks(listing) && listing.bestBefore ? <BestBefore date={listing.bestBefore} /> : <FreshnessBadge until={listing.availableUntil} />}
        </div>
        <h3 className="text-title font-bold">{listing.title}</h3>
        {listing.offer === 'combo' && listing.offerNote && <p className="-mt-1 truncate text-caption font-semibold text-sale">{listing.offerNote}</p>}
        {!!listing.tags?.length && (
          <p className="truncate text-caption text-text-2">
            {listing.tags
              .slice(0, 3)
              .map((tag) => t(`food.tags.${tag}`))
              .join(' · ')}
          </p>
        )}
        <p className="flex min-w-0 items-center gap-1 text-caption text-text-2">
          <span className="truncate">{listing.ownerName}</span>
          {listing.ownerVerified && (
            <>
              <CheckBadgeIcon className="size-4 shrink-0 text-primary" />
              <span className="sr-only">{t('listing.verified')}</span>
            </>
          )}
          <span className="shrink-0">· {t('market.kmAway', { km: listing.distanceKm.toFixed(1) })}</span>
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Price price={listing.price} originalPrice={listing.originalPrice} per={listing} />
          <span className="flex items-center gap-3">
            <FoodMark type={listing.foodType} />
            <span className="text-caption font-semibold">{leftLabel(listing)}</span>
          </span>
        </div>
      </div>
    </Link>
  );
}

/** "1+1" or "Combo": the deal, big enough to see on a photo. */
export function OfferBadge({ offer, className = '' }: { offer: 'bogo' | 'combo'; className?: string }) {
  const { t } = useTranslation();
  return <span className={`inline-flex items-center rounded-full bg-sale px-3 py-1 text-caption font-extrabold text-card shadow-card ${className}`}>{t(`food.offers.${offer}`)}</span>;
}

/** Sealed packaged food or dry groceries (from a home or a business), not cooked food. */
export const isPacks = (l: { itemKind?: string }) => l.itemKind === 'packaged' || l.itemKind === 'grocery';

/** What a listing or claim is counted in, old ones included. */
export type Portioned = { unit?: string; portionSize?: number; itemKind?: string };
type CountUnit = 'serving' | 'plate' | 'piece' | 'item';
function unitOf(x: Portioned): CountUnit | keyof typeof SIZE_LIMITS {
  if (isSized(x.unit)) return x.unit;
  if (x.unit === 'plate' || x.unit === 'piece') return x.unit;
  if (x.unit === 'items' || isPacks(x)) return 'item';
  return 'serving';
}

/** "20 plates", "6 × 500 g", "3 items", "12 servings" (older listings). */
export function useAmount() {
  const { t } = useTranslation();
  return (x: Portioned, count: number) => {
    const u = unitOf(x);
    return isSized(u) ? t('units.packs', { count, size: sizeLabel(u, x.portionSize ?? 1) }) : t(`units.count.${u}`, { count });
  };
}

/** What one portion is, for "₹40 / plate", "₹60 / 500 g". */
export function usePer() {
  const { t } = useTranslation();
  return (x: Portioned) => {
    const u = unitOf(x);
    return isSized(u) ? sizeLabel(u, x.portionSize ?? 1) : t(`units.per.${u}`);
  };
}

/** "12 servings left", "4 × 500 g left". */
export function useLeftLabel() {
  const { t } = useTranslation();
  const amount = useAmount();
  return (l: Portioned & { remainingQuantity: number }) => t('units.left', { amount: amount(l, l.remainingQuantity) });
}

/** "Best before 20 Dec", the date as printed on the pack (a calendar date, no time zone shift). */
export function BestBefore({ date }: { date: string }) {
  const { t, i18n } = useTranslation();
  const label = new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  return <Badge tone="neutral">{t('donate.bestBefore', { date: label })}</Badge>;
}

export function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-caption text-text-2">{label}</p>
      <p className="mt-1 text-h2 font-extrabold">{value}</p>
    </div>
  );
}

/** A QR code drawn as SVG in the current text colour (no image host, no inline HTML). */
export function QrCode({ value, label }: { value: string; label: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const size = qr.getModuleCount();
  const cells: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) if (qr.isDark(r, c)) cells.push(`M${c} ${r}h1v1h-1z`);
  }
  return (
    <svg role="img" aria-label={label} viewBox={`-2 -2 ${size + 4} ${size + 4}`} className="size-44 rounded-control bg-qr-bg p-1 text-qr-ink">
      <path d={cells.join('')} fill="currentColor" />
    </svg>
  );
}

/** − 1 + : big enough for a thumb, never past the limits. */
export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  const { t } = useTranslation();
  const button = 'inline-flex size-12 items-center justify-center rounded-control border border-border-strong bg-card text-h2 font-bold disabled:opacity-40';
  return (
    <div className="flex items-center gap-3" role="group" aria-label={label}>
      <button type="button" className={button} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} aria-label={t('market.less')}>
        −
      </button>
      <output className="min-w-12 text-center text-h2 font-extrabold" aria-live="polite">
        {value}
      </output>
      <button type="button" className={button} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} aria-label={t('market.more')}>
        +
      </button>
    </div>
  );
}

/**
 * The phone's location, asked for once. If it is refused or unavailable the
 * app says so and uses the default city instead of pretending.
 */
export function usePosition(): { center: LatLng; state: 'asking' | 'here' | 'fallback' } {
  const [result, setResult] = useState<{ center: LatLng; state: 'asking' | 'here' | 'fallback' }>({ center: DEFAULT_CENTER, state: 'asking' });
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setResult({ center: DEFAULT_CENTER, state: 'fallback' });
      return;
    }
    let alive = true;
    navigator.geolocation.getCurrentPosition(
      (p) => alive && setResult({ center: { lat: p.coords.latitude, lng: p.coords.longitude }, state: 'here' }),
      () => alive && setResult({ center: DEFAULT_CENTER, state: 'fallback' }),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 }
    );
    return () => {
      alive = false;
    };
  }, []);
  return result;
}

/** Loading, failed and empty are three different states (rule 9). */
export type Loadable<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; data: T };
