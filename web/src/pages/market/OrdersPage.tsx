import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText } from '../../auth/useSubmit';
import { Field, FormAlert } from '../../components/Field';
import { CheckIcon, ChevronRightIcon, MapPinIcon, RefreshIcon } from '../../components/icons';
import { ThanksDialog } from '../../components/ThanksDialog';
import { storage, STORAGE_KEYS } from '../../lib/storage';
import { needsThanks } from '../../lib/support';
import { Badge, QrCode, useTimeLeft, type Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { StarPicker, Stars } from '../../components/quality';
import { MAX_COMMENT, MAX_NOTE, REFUSAL_REASONS, SAFETY_REASONS, type RefusalReason } from '../../lib/quality';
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
  // A household that donated packs confirms those pickups here too (its own incoming claims).
  const [donated, setDonated] = useState<Claim[]>([]);

  useEffect(() => {
    if (status !== 'signedIn') return;
    let alive = true;
    (business ? marketApi.incoming() : marketApi.myClaims())
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    if (user?.accountType === 'buyer') {
      marketApi
        .incoming()
        .then((data) => alive && setDonated(data))
        .catch(() => alive && setDonated([]));
    }
    return () => {
      alive = false;
    };
  }, [status, business, user?.accountType, attempt]);

  const replaceDonated = useCallback((next: Claim) => setDonated((list) => list.map((c) => (c.id === next.id ? { ...c, ...next } : c))), []);

  // A pickup changed on this screen stays where it is until the next visit (no jumping cards).
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const replace = useCallback((next: Claim) => {
    setTouched((set) => new Set(set).add(next.id));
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
      {/* Only while that pickup is still waiting: not after it was cancelled or refused. */}
      {fresh && load.state === 'ready' && load.data.some((c) => c.id === fresh && c.status === 'reserved') && (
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
      {donated.length > 0 && (
        <section aria-labelledby="donated-title" className="mb-8">
          <h2 id="donated-title" className="mb-3 text-h2 font-bold">
            {t('donate.incomingTitle')}
          </h2>
          <div className="grid gap-4 md:grid-cols-2 md:items-start xl:grid-cols-3">
            {donated.map((c) => (
              <IncomingCard key={c.id} claim={c} onChange={replaceDonated} />
            ))}
          </div>
        </section>
      )}
      {/* Phones: one column. Wider: cards side by side. */}
      <div className="grid gap-4 md:grid-cols-2 md:items-start xl:grid-cols-3">
        {load.state === 'loading' && <p role="status">{t('discover.loading')}</p>}
        {load.state === 'failed' && <FormAlert>{t('orders.failed')}</FormAlert>}
        {load.state === 'ready' && load.data.length === 0 && (
          <div className="grid gap-3 card p-4 md:col-span-2 md:max-w-md">
            <p className="text-text-2">{business ? t('orders.emptyBusiness') : t('orders.empty')}</p>
            <Link to={business ? '/post' : '/discover'} className={buttonClass.primary}>
              {business ? t('nav.post') : t('nav.discover')}
            </Link>
          </div>
        )}
        {load.state === 'ready' &&
          load.data
            .filter((c) => needsAction(c, business) || touched.has(c.id))
            .map((c) => (business ? <IncomingCard key={c.id} claim={c} onChange={replace} /> : <MyClaimCard key={c.id} claim={c} highlight={c.id === fresh} onChange={replace} />))}
      </div>
      {load.state === 'ready' && load.data.some((c) => !needsAction(c, business) && !touched.has(c.id)) && (
        <section aria-labelledby="history-title" className="mt-8 grid gap-3">
          <h2 id="history-title" className="text-h2 font-bold">
            {t('orders.history')}
          </h2>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {load.data
              .filter((c) => !needsAction(c, business) && !touched.has(c.id))
              .map((c) => (
                <li key={c.id}>
                  <HistoryRow claim={c} business={business} />
                </li>
              ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

/** Shown in full at the top: waiting to be picked up, or (for the person who collected) waiting for a rating. */
export function needsAction(claim: Claim, business: boolean): boolean {
  return claim.status === 'reserved' || (!business && claim.status === 'collected' && !claim.review);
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

/** Where a pickup stands: reserved, pick up by …, picked up (or cancelled), each with its time. */
function Steps({ claim }: { claim: Claim }) {
  const { t, i18n } = useTranslation();
  const clock = (iso?: string) =>
    iso ? new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso)) : '';
  type Step = { key: string; label: string; when: string; state: 'done' | 'now' | 'next' | 'stopped' };
  const collected = claim.status === 'collected';
  const steps: Step[] =
    claim.status === 'cancelled' || claim.status === 'refused'
      ? [
          { key: 'reserved', label: t('orders.status.reserved'), when: clock(claim.createdAt), state: 'done' },
          { key: 'stopped', label: claim.status === 'refused' ? t('quality.refused') : t('orders.status.cancelled'), when: '', state: 'stopped' },
        ]
      : [
          { key: 'reserved', label: t('orders.status.reserved'), when: clock(claim.createdAt), state: 'done' },
          { key: 'pickup', label: t('orders.step.pickup'), when: t('orders.step.by', { time: clock(claim.pickupUntil) }), state: collected ? 'done' : 'now' },
          { key: 'collected', label: t('orders.status.collected'), when: clock(claim.collectedAt), state: collected ? 'done' : 'next' },
        ];
  const dot = {
    done: 'border-primary bg-primary text-on-primary',
    now: 'border-primary bg-card text-primary-ink ring-4 ring-primary-soft',
    next: 'border-border-strong bg-card text-text-2',
    stopped: 'border-danger bg-card text-danger',
  };
  return (
    <ol className="flex items-start">
      {steps.map((step, i) => (
        <li key={step.key} aria-current={step.state === 'now' ? 'step' : undefined} className="relative flex flex-1 flex-col items-center px-1 text-center">
          {i > 0 && (
            <span
              aria-hidden="true"
              className={`absolute top-4 right-1/2 h-1 w-full -translate-y-1/2 ${step.state === 'next' ? 'bg-border' : step.state === 'stopped' ? 'bg-danger' : 'bg-primary'}`}
            />
          )}
          <span aria-hidden="true" className={`relative z-10 inline-flex size-8 items-center justify-center rounded-full border-2 text-caption font-bold ${dot[step.state]}`}>
            {step.state === 'done' ? <CheckIcon className="size-4" /> : step.state === 'stopped' ? '✕' : i + 1}
          </span>
          <span className="mt-1 text-caption leading-tight font-bold">{step.label}</span>
          {step.when && <span className="text-caption leading-tight text-text-2">{step.when}</span>}
        </li>
      ))}
    </ol>
  );
}

/** A line of facts at the top of a pickup, like an order summary. */
function Summary({ claim }: { claim: Claim }) {
  const { t } = useTranslation();
  const items = [
    { label: claim.unit === 'items' ? t('orders.summary.items') : t('orders.summary.servings'), value: String(claim.quantity) },
    { label: t('orders.summary.total'), value: claim.total > 0 ? rupees(claim.total) : t('market.free') },
    { label: t('orders.summary.area'), value: claim.area },
  ];
  return (
    <dl className="grid grid-cols-3 divide-x divide-border rounded-control bg-muted py-2 text-center">
      {items.map((item) => (
        <div key={item.label} className="min-w-0 px-2">
          <dt className="text-caption text-text-2">{item.label}</dt>
          <dd className="truncate font-bold">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function MyClaimCard({ claim, highlight, onChange, detail = false }: { claim: Claim; highlight: boolean; onChange: (c: Claim) => void; detail?: boolean }) {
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
        {claim.photo && <img src={claim.photo} alt="" className="size-16 shrink-0 rounded-control bg-muted object-cover" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-title font-bold break-words">{claim.listingTitle}</h2>
          <p className="text-caption text-text-2">{claim.ownerName}</p>
        </div>
        {!detail && <DetailsLink id={claim.id} />}
      </div>
      <Summary claim={claim} />
      <Steps claim={claim} />
      {active && (
        <>
          <div className="grid justify-items-center gap-2 rounded-card bg-muted p-4 text-center">
            <p className="font-semibold">{t('orders.showCode')}</p>
            <QrCode value={`annapurna:pickup:${claim.id}:${claim.pickupCode}`} label={t('orders.qrLabel', { code: claim.pickupCode })} />
            <p className="text-h1 font-extrabold tracking-[0.3em]" aria-label={t('orders.codeLabel', { code: claim.pickupCode.split('').join(' ') })}>
              {claim.pickupCode}
            </p>
          </div>
          <div className="grid gap-3 rounded-card border border-border p-4">
            <p className="flex items-start gap-2">
              <MapPinIcon className="mt-0.5 size-5 shrink-0 text-primary-ink" />
              <span>
                <span className="block text-caption text-text-2">{t('orders.address')}</span>
                <span className="font-semibold">{claim.address}</span>
              </span>
            </p>
            <p className="text-caption text-text-2">
              {t('listing.pickupBy')}: <strong className="text-text">{pickupLeft}</strong>
            </p>
            {claim.total > 0 && <p className="text-caption font-semibold">{t('orders.payAtPickup', { total: rupees(claim.total) })}</p>}
            {/* Opens the phone's maps app with the pickup point as destination. */}
            <a href={directionsUrl(claim.location)} target="_blank" rel="noopener noreferrer" className={buttonClass.primary}>
              <MapPinIcon className="size-5" />
              {t('orders.directions')}
            </a>
          </div>
          {error && <FormAlert>{errorText(error)}</FormAlert>}
          <button type="button" disabled={busy} onClick={() => void cancel()} className={buttonClass.secondary}>
            {t('orders.cancel')}
          </button>
          <RefusePanel claim={claim} onChange={onChange} />
        </>
      )}
      {claim.status === 'refused' && claim.refusal && <RefusalNote claim={claim} mine />}
      {claim.status === 'collected' && <Badge tone="donate">{t('orders.thanks')}</Badge>}
      {claim.status === 'collected' && (claim.review ? <ReviewNote review={claim.review} mine /> : <RatePanel claim={claim} onChange={onChange} />)}
    </article>
  );
}

export function IncomingCard({ claim, onChange, detail = false }: { claim: Claim; onChange: (c: Claim) => void; detail?: boolean }) {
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
    <article className="grid gap-3 card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-title font-bold break-words">{claim.claimantName}</h2>
          <p className="text-caption text-text-2">{claim.listingTitle}</p>
        </div>
        {!detail && <DetailsLink id={claim.id} />}
      </div>
      <Summary claim={claim} />
      <Steps claim={claim} />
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
      {claim.status === 'refused' && claim.refusal && <RefusalNote claim={claim} />}
      {claim.review && <ReviewNote review={claim.review} />}
    </article>
  );
}

/**
 * At the counter: "this is not right". A reason is required; a safety reason
 * also takes the listing down for everyone (said before confirming).
 */
function RefusePanel({ claim, onChange }: { claim: Claim; onChange: (c: Claim) => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<RefusalReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-touch text-caption font-bold text-danger underline underline-offset-4">
        {t('quality.refuseOpen')}
      </button>
    );
  }
  const submit = async () => {
    if (!reason) return setError(t('quality.errors.reason'));
    if (reason === 'other' && !note.trim()) return setError(t('quality.errors.note'));
    setBusy(true);
    setError(null);
    try {
      onChange(await marketApi.refuseClaim(claim.id, reason, note.trim() || undefined));
    } catch (err) {
      setError(err instanceof AuthError && err.serverCode === 'not_reserved' ? t('quality.errors.notReserved') : errorText(err instanceof AuthError ? err : new AuthError('server')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset className="grid gap-3 rounded-card border-2 border-danger p-4">
      <legend className="px-1 font-bold">{t('quality.refuseTitle')}</legend>
      <p className="text-caption text-text-2">{t('quality.refuseHint')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {REFUSAL_REASONS.map((r) => (
          <label key={r} className="flex min-h-touch cursor-pointer items-center gap-3 rounded-control border border-border px-3 has-[:checked]:border-danger">
            <input type="radio" name={`refuse-${claim.id}`} checked={reason === r} onChange={() => setReason(r)} className="size-5 shrink-0 accent-primary" />
            <span className="font-semibold">{t(`quality.reasons.${r}`)}</span>
          </label>
        ))}
      </div>
      {reason && SAFETY_REASONS.includes(reason) && <p className="rounded-control bg-urgent-soft p-3 text-caption font-semibold text-urgent">{t('quality.safetyNote')}</p>}
      <div className="grid gap-1">
        <label htmlFor={`refuse-note-${claim.id}`} className="font-semibold">
          {reason === 'other' ? t('quality.noteRequired') : t('quality.noteLabel')}
        </label>
        <textarea
          id={`refuse-note-${claim.id}`}
          rows={2}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-control border border-border-strong bg-card p-3 text-text focus-visible:border-primary"
        />
      </div>
      {error && <FormAlert>{error}</FormAlert>}
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={busy} onClick={() => void submit()} className={`${buttonClass.primary} bg-danger`}>
          {busy ? t('auth.busy') : t('quality.refuseConfirm')}
        </button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className={buttonClass.secondary}>
          {t('quality.keep')}
        </button>
      </div>
    </fieldset>
  );
}

function RefusalNote({ claim, mine = false }: { claim: Claim; mine?: boolean }) {
  const { t } = useTranslation();
  const refusal = claim.refusal as NonNullable<Claim['refusal']>;
  return (
    <div role="note" className="grid gap-1 rounded-card bg-urgent-soft p-3 text-urgent">
      <p className="font-bold">
        {mine ? t('quality.youRefused') : t('quality.theyRefused', { name: claim.claimantName })}: {t(`quality.reasons.${refusal.reason}`)}
      </p>
      {refusal.note && <p className="break-words">“{refusal.note}”</p>}
      {SAFETY_REASONS.includes(refusal.reason) && <p className="text-caption font-semibold">{t('quality.takenDown')}</p>}
    </div>
  );
}

/** After collecting: how was it? Once, never edited. */
function RatePanel({ claim, onChange }: { claim: Claim; onChange: (c: Claim) => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!stars) return setError(t('quality.errors.stars'));
    setBusy(true);
    setError(null);
    try {
      onChange(await marketApi.reviewClaim(claim.id, stars, comment.trim() || undefined));
    } catch (err) {
      setError(errorText(err instanceof AuthError ? err : new AuthError('server')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3 rounded-card border border-border p-4">
      <p className="font-bold">{t('quality.rateTitle')}</p>
      <StarPicker name={`stars-${claim.id}`} value={stars} onChange={setStars} />
      <div className="grid gap-1">
        <label htmlFor={`comment-${claim.id}`} className="font-semibold">
          {t('quality.commentLabel')}
        </label>
        <textarea
          id={`comment-${claim.id}`}
          rows={2}
          maxLength={MAX_COMMENT}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="w-full rounded-control border border-border-strong bg-card p-3 text-text focus-visible:border-primary"
        />
        <p className="text-caption text-text-2">{t('quality.commentHint')}</p>
      </div>
      {error && <FormAlert>{error}</FormAlert>}
      <button type="button" disabled={busy} onClick={() => void send()} className={buttonClass.primary}>
        {busy ? t('auth.busy') : t('quality.rateSend')}
      </button>
    </div>
  );
}

function ReviewNote({ review, mine = false }: { review: NonNullable<Claim['review']>; mine?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-1 rounded-card bg-muted p-3">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {mine ? t('quality.youRated') : t('quality.theyRated')} <Stars value={review.stars} size="text-body" />
      </p>
      {review.comment && <p className="break-words">“{review.comment}”</p>}
    </div>
  );
}

function DetailsLink({ id }: { id: string }) {
  const { t } = useTranslation();
  return (
    <Link to={`/orders/${id}`} className="inline-flex min-h-touch shrink-0 items-center px-1 text-caption font-bold text-primary-ink underline underline-offset-4">
      {t('orders.details')}
    </Link>
  );
}

export function StatusBadge({ claim }: { claim: Claim }) {
  const { t } = useTranslation();
  const map = {
    reserved: ['primary', t('orders.status.reserved')],
    collected: ['donate', t('orders.status.collected')],
    cancelled: ['neutral', t('orders.status.cancelled')],
    refused: ['urgent', t('quality.refused')],
  } as const;
  const [tone, label] = map[claim.status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** A finished pickup in the history: one tap opens everything about it. */
function HistoryRow({ claim, business }: { claim: Claim; business: boolean }) {
  const { t, i18n } = useTranslation();
  const when = new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' }).format(
    new Date(claim.collectedAt ?? claim.refusedAt ?? claim.updatedAt ?? claim.createdAt),
  );
  return (
    <Link to={`/orders/${claim.id}`} className="relative flex items-center gap-3 card p-3 transition hover:bg-muted">
      {claim.photo ? (
        <img src={claim.photo} alt="" className="size-14 shrink-0 rounded-control bg-muted object-cover" />
      ) : (
        <span aria-hidden="true" className="size-14 shrink-0 rounded-control bg-muted" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{claim.listingTitle}</span>
        <span className="block truncate text-caption text-text-2">
          {business ? claim.claimantName : claim.ownerName} · {when} · {claim.total > 0 ? rupees(claim.total) : t('market.free')}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-2">
          <StatusBadge claim={claim} />
          {claim.review && <Stars value={claim.review.stars} size="text-caption" />}
        </span>
      </span>
      <ChevronRightIcon className="size-5 shrink-0 text-text-2" />
    </Link>
  );
}
