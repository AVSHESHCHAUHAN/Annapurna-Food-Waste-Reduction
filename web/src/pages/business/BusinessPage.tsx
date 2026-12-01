import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { CheckBadgeIcon, ClockIcon, MapPinIcon } from '../../components/icons';
import { Badge, ListingCard, usePosition, type Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { RatingLine, ReviewList } from '../../components/quality';
import { Avatar } from '../../components/SideNav';
import { buttonClass } from '../../components/ui';
import { isOpenNow, todaysHours, WEEKDAYS } from '../../lib/business';
import { businessApi, type BusinessPage as Business, type PublicBusiness } from '../../services/api/business';
import { AuthError } from '../../services/api/types';

/** "Open now · Today 10:00 – 22:30", from the hours on read (never stored). */
export function OpenStatus({ business }: { business: Pick<PublicBusiness, 'hours'> }) {
  const { t } = useTranslation();
  const open = isOpenNow(business.hours);
  const today = todaysHours(business.hours);
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-caption font-semibold">
      <Badge tone={open ? 'donate' : 'neutral'}>{open ? t('business.page.openNow') : t('business.page.closedNow')}</Badge>
      <span className="inline-flex items-center gap-1 text-text-2">
        <ClockIcon className="size-4" />
        {today.closed
          ? t('business.page.closedToday')
          : t('business.page.todayHours', {
              open: today.open,
              close: today.close,
            })}
      </span>
    </span>
  );
}

/** A business's own page: who it is, when it is open, and its food available now. */
export function BusinessPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { status } = useAuth();
  const { center, state: where } = usePosition();
  const [load, setLoad] = useState<Loadable<Business> | { state: 'missing' }>({
    state: 'loading',
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (where === 'asking' || status !== 'signedIn') return;
    let alive = true;
    setLoad({ state: 'loading' });
    businessApi
      .page(id, center)
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch((err: unknown) => alive && setLoad(err instanceof AuthError && err.serverCode === 'not_found' ? { state: 'missing' } : { state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [id, center, where, status, attempt]);

  if (status === 'signedOut') return <Navigate to="/login" replace />;

  if (load.state !== 'ready') {
    return (
      <Page width="wide">
        {load.state === 'loading' && (
          <p role="status" className="text-text-2">
            {t('business.page.loading')}
          </p>
        )}
        {load.state === 'missing' && <p className="card p-4 text-text-2">{t('business.page.notFound')}</p>}
        {load.state === 'failed' && (
          <div className="grid gap-3">
            <FormAlert>{t('business.page.failed')}</FormAlert>
            <button type="button" className={buttonClass.secondary} onClick={() => setAttempt((n) => n + 1)}>
              {t('admin.retry')}
            </button>
          </div>
        )}
      </Page>
    );
  }

  const b = load.data;
  return (
    <Page width="wide">
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
        <div className="grid gap-6">
          <section aria-labelledby="business-name" className="card p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <Avatar name={b.name} />
              <div className="min-w-0 flex-1">
                <h1 id="business-name" className="text-h1 font-extrabold tracking-tight break-words">
                  {b.name}
                </h1>
                <p className="mt-1 text-text-2">{[t(`business.types.${b.type}`), ...b.cuisines.map((c) => t(`business.cuisines.${c}`))].join(' · ')}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption font-semibold text-text-2">
                  <span className="inline-flex items-center gap-1">
                    <MapPinIcon className="size-4" />
                    {`${b.area}, ${b.city}`}
                  </span>
                  {typeof b.distanceKm === 'number' && <span>{t('business.page.away', { km: b.distanceKm.toFixed(1) })}</span>}
                  {b.verified && (
                    <span className="inline-flex items-center gap-1 text-primary-ink">
                      <CheckBadgeIcon className="size-4" />
                      {t('business.page.verified')}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <OpenStatus business={b} />
              <RatingLine rating={b.rating} />
            </div>
            {b.features.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {b.features.map((f) => (
                  <li key={f}>
                    <Badge tone="primary">{t(`business.features.${f}`)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="business-food" className="grid gap-4">
            <h2 id="business-food" className="text-h2 font-bold">
              {t('business.page.liveFood')}
            </h2>
            {b.listings.length === 0 ? (
              <p className="card p-4 text-text-2">{t('business.page.noFood')}</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {b.listings.map((l) => (
                  <li key={l.id}>
                    <ListingCard listing={l} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="business-reviews" className="grid gap-4 card p-5">
            <h2 id="business-reviews" className="text-h2 font-bold">
              {t('quality.reviewsTitle')}
            </h2>
            {b.rating.count > 0 && <RatingLine rating={b.rating} />}
            <ReviewList reviews={b.reviews} />
          </section>
        </div>

        <aside className="grid gap-4">
          <section aria-labelledby="business-hours-title" className="card p-5">
            <h2 id="business-hours-title" className="text-title font-bold">
              {t('business.page.weekHours')}
            </h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-caption">
              {WEEKDAYS.map((d) => {
                const h = b.hours[d];
                return (
                  <div key={d} className="contents">
                    <dt className="font-semibold">{t(`business.days.${d}`)}</dt>
                    <dd className="text-right text-text-2 tabular-nums">{h.closed ? t('business.closed') : `${h.open} – ${h.close}`}</dd>
                  </div>
                );
              })}
            </dl>
            {b.holidays && <p className="mt-3 text-caption text-text-2">{t('business.page.holidays', { text: b.holidays })}</p>}
          </section>
          <section className="card grid gap-3 p-5 text-caption">
            <p className="font-semibold">
              {t('business.page.pay', {
                list: b.payments.map((p) => t(`business.payments.${p}`)).join(', '),
              })}
            </p>
            <p className="text-text-2">{t('business.page.privateNote')}</p>
            {(b.zomatoUrl || b.swiggyUrl) && (
              <div className="flex flex-wrap items-center gap-x-4">
                <span className="text-text-2">{t('business.page.links')}</span>
                {b.zomatoUrl && (
                  <a
                    href={b.zomatoUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-touch items-center font-bold text-primary-ink underline underline-offset-4"
                  >
                    Zomato
                  </a>
                )}
                {b.swiggyUrl && (
                  <a
                    href={b.swiggyUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-touch items-center font-bold text-primary-ink underline underline-offset-4"
                  >
                    Swiggy
                  </a>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>
    </Page>
  );
}
