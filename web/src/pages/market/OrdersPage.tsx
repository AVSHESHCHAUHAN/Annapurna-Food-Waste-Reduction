import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText } from '../../auth/useSubmit';
import { Field, FormAlert } from '../../components/Field';
import { RefreshIcon } from '../../components/icons';
import { ThanksDialog } from '../../components/ThanksDialog';
import { storage, STORAGE_KEYS } from '../../lib/storage';
import { needsThanks } from '../../lib/support';
import { Badge, QrCode, useTimeLeft, type Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { buttonClass } from '../../components/ui';
import { rupees } from '../../lib/fees';
import { marketApi, MARKET_ENABLED, type Claim } from '../../services/api/market';
import { AuthError } from '../../services/api/types';
import { directionsUrl } from '../../utils/geo';

/** One screen for both sides of a pickup (rule 5): what I claimed, or claims on my food. */
export function OrdersPage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  const [load, setLoad] = useState<Loadable<Claim[]>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [, setThanked] = useState(0);
  const business = user?.accountType === 'business';

  useEffect(() => {
    if (status !== 'signedIn') return;
    let alive = true;
    (business ? marketApi.incoming() : marketApi.myClaims())
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [status, business, attempt]);

  const replace = useCallback((next: Claim) => {
    setLoad((l) => (l.state === 'ready' ? { state: 'ready', data: l.data.map((c) => (c.id === next.id ? { ...c, ...next } : c)) } : l));
  }, []);

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;

  const fresh = params.get('new');
  // A buyer's or NGO's pickup that was just handed over: say thank you, once.
  const thankFor = !business && load.state === 'ready' ? load.data.find((c) => needsThanks(c, thankedIds())) : undefined;

  return (
    <Page
      width="wide"
      title={business ? t('orders.titleBusiness') : t('orders.title')}
      actions={
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={buttonClass.secondary}>
          <RefreshIcon className="size-5" />
          {t('orders.refresh')}
        </button>
      }
    >
      {fresh && (
        <div className="mb-4">
          <FormAlert tone="info">{t('orders.created')}</FormAlert>
        </div>
      )}
      {thankFor && (
        <ThanksDialog
          key={thankFor.id}
          onClose={() => {
            rememberThanks(thankFor.id);
            setThanked((n) => n + 1);
          }}
        />
      )}
      {/* Phones: one column. Wider: cards side by side. */}
      <div className="grid gap-4 md:grid-cols-2 md:items-start xl:grid-cols-3">
        {load.state === 'loading' && <p role="status">{t('discover.loading')}</p>}
        {load.state === 'failed' && <FormAlert>{t('orders.failed')}</FormAlert>}
        {load.state === 'ready' && load.data.length === 0 && (
          <div className="grid gap-3 rounded-card border border-border bg-card p-4 md:col-span-2 md:max-w-md">
            <p className="text-text-2">{business ? t('orders.emptyBusiness') : t('orders.empty')}</p>
            <Link to={business ? '/post' : '/discover'} className={buttonClass.primary}>
              {business ? t('nav.post') : t('nav.discover')}
            </Link>
          </div>
        )}
        {load.state === 'ready' &&
          load.data.map((c) => (business ? <IncomingCard key={c.id} claim={c} onChange={replace} /> : <MyClaimCard key={c.id} claim={c} highlight={c.id === fresh} onChange={replace} />))}
      </div>
    </Page>
  );
}

/** Pickups already thanked for on this device (kept short). */
function thankedIds(): string[] {
  try {
    const saved: unknown = JSON.parse(storage.get(STORAGE_KEYS.thanked) ?? '[]');
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function rememberThanks(id: string) {
  const ids = thankedIds();
  if (!ids.includes(id)) storage.set(STORAGE_KEYS.thanked, JSON.stringify([...ids, id].slice(-50)));
}

function Timeline({ claim }: { claim: Claim }) {
  const { t } = useTranslation();
  const steps = claim.status === 'cancelled' ? (['reserved', 'cancelled'] as const) : (['reserved', 'collected'] as const);
  const reached = (s: string) => s === 'reserved' || s === claim.status;
  return (
    <ol className="flex items-center gap-2 text-caption font-semibold">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden="true" className="h-0.5 w-6 bg-border" />}
          <span className={`inline-flex items-center gap-1 ${reached(s) ? 'text-primary-ink' : 'text-text-2'}`}>
            <span aria-hidden="true" className={`size-3 rounded-full ${reached(s) ? (s === 'cancelled' ? 'bg-danger' : 'bg-primary') : 'bg-border'}`} />
            {t(`orders.status.${s}`)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function MyClaimCard({ claim, highlight, onChange }: { claim: Claim; highlight: boolean; onChange: (c: Claim) => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const pickupLeft = useTimeLeft(claim.pickupUntil);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);
  const active = claim.status === 'reserved';

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await marketApi.cancelClaim(claim.id));
    } catch (err) {
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`grid gap-3 rounded-card border-2 bg-card p-4 ${highlight ? 'border-primary' : 'border-border'}`}>
      <div className="flex gap-3">
        {claim.photo && <img src={claim.photo} alt="" className="size-16 shrink-0 rounded-control object-cover" />}
        <div className="min-w-0">
          <h2 className="text-title font-bold">{claim.listingTitle}</h2>
          <p className="text-caption text-text-2">
            {claim.ownerName} · {t('orders.servings', { count: claim.quantity })}
            {claim.total > 0 && ` · ${rupees(claim.total)}`}
          </p>
        </div>
      </div>
      <Timeline claim={claim} />
      {active && (
        <>
          <div className="grid justify-items-center gap-2 rounded-card bg-muted p-4 text-center">
            <p className="font-semibold">{t('orders.showCode')}</p>
            <QrCode value={`annapurna:pickup:${claim.id}:${claim.pickupCode}`} label={t('orders.qrLabel', { code: claim.pickupCode })} />
            <p className="text-h1 font-extrabold tracking-[0.3em]" aria-label={t('orders.codeLabel', { code: claim.pickupCode.split('').join(' ') })}>
              {claim.pickupCode}
            </p>
          </div>
          <dl className="grid gap-2">
            <div>
              <dt className="text-caption text-text-2">{t('orders.address')}</dt>
              <dd className="font-semibold">{claim.address}</dd>
            </div>
            <div>
              <dt className="text-caption text-text-2">{t('listing.pickupBy')}</dt>
              <dd className="font-semibold">{pickupLeft}</dd>
            </div>
            {claim.total > 0 && <dd className="text-caption">{t('orders.payAtPickup', { total: rupees(claim.total) })}</dd>}
          </dl>
          <a href={directionsUrl(claim.location)} target="_blank" rel="noopener noreferrer" className={buttonClass.primary}>
            {t('orders.directions')}
          </a>
          {error && <FormAlert>{errorText(error)}</FormAlert>}
          <button type="button" disabled={busy} onClick={() => void cancel()} className={buttonClass.secondary}>
            {t('orders.cancel')}
          </button>
        </>
      )}
      {claim.status === 'collected' && <Badge tone="donate">{t('orders.thanks')}</Badge>}
    </article>
  );
}

function IncomingCard({ claim, onChange }: { claim: Claim; onChange: (c: Claim) => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      onChange(await marketApi.confirmPickup(claim.id, code));
    } catch (err) {
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="grid gap-3 rounded-card border border-border bg-card p-4">
      <h2 className="text-title font-bold">{claim.claimantName}</h2>
      <p className="text-caption text-text-2">
        {claim.listingTitle} · {t('orders.servings', { count: claim.quantity })}
        {claim.total > 0 && ` · ${rupees(claim.total)}`}
      </p>
      <Timeline claim={claim} />
      {claim.status === 'reserved' && (
        <div className="grid gap-2">
          <Field
            id={`code-${claim.id}`}
            label={t('orders.enterCode')}
            inputMode="numeric"
            maxLength={4}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="text-h2 tracking-[0.3em]"
            hint={claim.demoCode ? t('orders.demoCode', { code: claim.demoCode }) : undefined}
          />
          {error && <FormAlert>{error.serverCode === 'code_wrong' ? t('orders.codeWrong') : errorText(error)}</FormAlert>}
          <button type="button" disabled={busy || code.length !== 4} onClick={() => void confirm()} className={buttonClass.primary}>
            {busy ? t('auth.busy') : t('orders.confirm')}
          </button>
        </div>
      )}
      {claim.status === 'collected' && <Badge tone="donate">{t('orders.handedOver')}</Badge>}
    </article>
  );
}
