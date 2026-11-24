import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { FormAlert } from '../../components/Field';
import { Badge, KindBadge, StatCard, type Loadable } from '../../components/market';
import { buttonClass } from '../../components/ui';
import { rupees, saleSplit } from '../../lib/fees';
import { marketApi, MARKET_ENABLED, type Claim, type Listing } from '../../services/api/market';

export function DashboardPage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  const [load, setLoad] = useState<Loadable<{ listings: Listing[]; claims: Claim[] }>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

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

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;
  if (user && user.accountType !== 'business') return <Navigate to="/discover" replace />;

  const data = load.state === 'ready' ? load.data : { listings: [], claims: [] };
  const collected = data.claims.filter((c) => c.status === 'collected');
  const donated = collected.filter((c) => c.kind === 'donation').reduce((n, c) => n + c.quantity, 0);
  const sold = collected.filter((c) => c.kind === 'sale');
  const salesTotal = sold.reduce((n, c) => n + c.total, 0);
  const payout = sold.reduce((n, c) => n + saleSplit(c.total).payout, 0);
  const waiting = data.claims.filter((c) => c.status === 'reserved').length;
  const active = data.listings.filter((l) => l.status === 'active' && Date.parse(l.availableUntil) > Date.now()).length;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-28">
      <h1 className="text-h1 font-extrabold">{t('dashboard.hello', { name: user?.businessName || user?.name || '' })}</h1>
      {params.get('posted') && (
        <div className="mt-4">
          <FormAlert tone="info">{t('dashboard.posted')}</FormAlert>
        </div>
      )}
      {user && user.verificationStatus !== 'verified' && (
        <div className="mt-4">
          <FormAlert tone="info">
            {t('post.verifyFirst')}{' '}
            <Link to="/get-verified" className="underline">
              {t('auth.account.getVerified')}
            </Link>
          </FormAlert>
        </div>
      )}

      {load.state === 'failed' && (
        <div className="mt-4 grid gap-3">
          <FormAlert>{t('dashboard.failed')}</FormAlert>
          <button type="button" className={buttonClass.secondary} onClick={() => setAttempt((n) => n + 1)}>
            {t('admin.retry')}
          </button>
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label={t('dashboard.active')} value={load.state === 'ready' ? active : '…'} />
        <StatCard label={t('dashboard.waiting')} value={load.state === 'ready' ? waiting : '…'} />
        <StatCard label={t('dashboard.donated')} value={load.state === 'ready' ? donated : '…'} />
        <StatCard label={t('dashboard.earned')} value={load.state === 'ready' ? rupees(payout) : '…'} />
      </div>
      {salesTotal > 0 && <p className="mt-2 text-caption text-text-2">{t('dashboard.feeNote', { total: rupees(salesTotal), payout: rupees(payout) })}</p>}

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Link to="/post" className={buttonClass.primary}>
          {t('nav.post')}
        </Link>
        <Link to="/orders" className={buttonClass.secondary}>
          {t('dashboard.pickups', { count: waiting })}
        </Link>
      </div>

      <h2 className="mt-8 text-h2 font-bold">{t('dashboard.myListings')}</h2>
      {load.state === 'loading' && <p role="status">{t('discover.loading')}</p>}
      {load.state === 'ready' && data.listings.length === 0 && <p className="mt-2 text-text-2">{t('dashboard.noListings')}</p>}
      <ul className="mt-3 grid gap-3">
        {data.listings.map((l) => (
          <li key={l.id} className="flex gap-3 rounded-card border border-border bg-card p-3">
            <img src={l.photos[0]} alt="" className="size-16 shrink-0 rounded-control object-cover" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{l.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <KindBadge kind={l.kind} />
                <Badge tone="neutral">{t(`dashboard.status.${l.status}`)}</Badge>
                <span className="text-caption">{t('dashboard.left', { left: l.remainingQuantity, total: l.quantity })}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
