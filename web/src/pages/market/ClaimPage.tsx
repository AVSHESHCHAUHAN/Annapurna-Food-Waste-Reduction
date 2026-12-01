import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { MapPinIcon } from '../../components/icons';
import type { Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { buttonClass } from '../../components/ui';
import { rupees } from '../../lib/fees';
import { marketApi, MARKET_ENABLED, type Claim } from '../../services/api/market';
import { AuthError } from '../../services/api/types';
import { directionsUrl } from '../../utils/geo';
import { IncomingCard, MyClaimCard, StatusBadge } from './OrdersPage';

/**
 * One pickup, everything about it: the same card as on Pickups (with its
 * actions: code, cancel, refuse, rate, confirm), then the full record with
 * dates and times. Either side may open it; the server decides what each sees.
 */
export function ClaimPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { status, user } = useAuth();
  const [load, setLoad] = useState<Loadable<Claim> | { state: 'missing' }>({ state: 'loading' });

  useEffect(() => {
    if (status !== 'signedIn') return;
    let alive = true;
    marketApi
      .claimById(id)
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch((err: unknown) => alive && setLoad(err instanceof AuthError && err.code === 'invalid' ? { state: 'missing' } : { state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [id, status]);

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;

  const back = (
    <Link to="/orders" className="inline-flex min-h-touch items-center font-bold text-primary-ink underline underline-offset-4">
      ← {t('orders.backToAll')}
    </Link>
  );

  if (load.state !== 'ready') {
    return (
      <Page width="narrow" title={t('orders.detail.title')}>
        <div className="grid gap-4">
          {load.state === 'loading' && <p role="status">{t('discover.loading')}</p>}
          {load.state === 'failed' && <FormAlert>{t('orders.failed')}</FormAlert>}
          {load.state === 'missing' && <FormAlert>{t('orders.detail.notFound')}</FormAlert>}
          {back}
        </div>
      </Page>
    );
  }

  const claim = load.data;
  const mine = claim.claimantId === user?.id;
  const update = (next: Claim) => setLoad({ state: 'ready', data: { ...claim, ...next } });
  const dateTime = (iso?: string) =>
    iso ? new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '';
  const saved = claim.originalTotal && claim.originalTotal > claim.total ? claim.originalTotal - claim.total : 0;
  const ended =
    claim.status === 'collected'
      ? [t('orders.detail.collectedAt'), dateTime(claim.collectedAt)]
      : claim.status === 'refused'
        ? [t('orders.detail.refusedAt'), dateTime(claim.refusedAt ?? claim.updatedAt)]
        : claim.status === 'cancelled'
          ? [t('orders.detail.cancelledAt'), dateTime(claim.updatedAt)]
          : null;

  return (
    <Page width="narrow" title={t('orders.detail.title')}>
      <div className="grid gap-5">
        {back}
        {mine ? <MyClaimCard claim={claim} highlight={false} onChange={update} detail /> : <IncomingCard claim={claim} onChange={update} detail />}

        <section aria-labelledby="record-title" className="grid gap-4 card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="record-title" className="text-title font-bold">
              {t('orders.detail.record')}
            </h2>
            <StatusBadge claim={claim} />
          </div>
          <dl className="grid gap-3">
            <Row label={t('orders.detail.number')}>
              <span className="font-mono">{claim.id.slice(-8).toUpperCase()}</span>
            </Row>
            <Row label={t('orders.detail.type')}>{claim.kind === 'donation' ? t('market.kind.donation') : t('market.kind.sale')}</Row>
            <Row label={mine ? t('orders.detail.from') : t('orders.detail.to')}>
              {/* A household donor has no public page (unit 'items' = a home donation). */}
              {mine && claim.unit !== 'items' ? (
                <Link to={`/b/${claim.ownerId}`} className="font-semibold underline underline-offset-4">
                  {claim.ownerName}
                </Link>
              ) : mine ? (
                claim.ownerName
              ) : (
                claim.claimantName
              )}
            </Row>
            <Row label={claim.unit === 'items' ? t('orders.summary.items') : t('orders.summary.servings')}>{String(claim.quantity)}</Row>
            <Row label={t('orders.summary.total')}>{claim.total > 0 ? rupees(claim.total) : t('market.free')}</Row>
            {saved > 0 && mine && <Row label={t('orders.detail.saved')}>{rupees(saved)}</Row>}
            <Row label={t('orders.detail.reservedAt')}>{dateTime(claim.createdAt)}</Row>
            <Row label={t('orders.detail.pickupBy')}>{dateTime(claim.pickupUntil)}</Row>
            {ended && <Row label={ended[0] as string}>{ended[1]}</Row>}
            <Row label={t('orders.address')}>{claim.address}</Row>
          </dl>
          {claim.status === 'reserved' && mine && (
            <a href={directionsUrl(claim.location)} target="_blank" rel="noopener noreferrer" className={buttonClass.secondary}>
              <MapPinIcon className="size-5" />
              {t('orders.directions')}
            </a>
          )}
          {claim.status === 'reserved' && (
            <Link to={`/listing/${claim.listingId}`} className={buttonClass.secondary}>
              {t('orders.detail.seeFood')}
            </Link>
          )}
        </section>
      </div>
    </Page>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 border-b border-border pb-2 last:border-0 last:pb-0">
      <dt className="text-caption text-text-2">{label}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}
