import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText } from '../../auth/useSubmit';
import { validateReason } from '../../auth/validate';
import { FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { AuthError } from '../../services/api/types';
import type { ComponentType } from 'react';
import { BarChart } from '../../components/BarChart';
import { BagIcon, ClockIcon, HandIcon, HeartIcon, QrIcon, StoreIcon, UserIcon } from '../../components/icons';
import { verificationApi, type Overview, type QueueItem } from '../../services/api/verification';
import { Page } from '../../components/Page';
import { tapLinkClass } from '../auth/AuthCard';

type Load = { state: 'loading' } | { state: 'failed'; error: AuthError } | { state: 'ready'; items: QueueItem[]; overview: Overview };

const FILE_EXTENSION: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };

/**
 * The verification queue. Hiding the link is not access control (rule 12):
 * the server refuses every request here from anyone who is not an admin.
 */
export function AdminPage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const errorText = useErrorText();
  const isAdmin = status === 'signedIn' && user?.isAdmin === true;

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    setLoad({ state: 'loading' });
    Promise.all([verificationApi.listPending(), verificationApi.overview()])
      .then(([items, overview]) => alive && setLoad({ state: 'ready', items, overview }))
      .catch((err: unknown) => alive && setLoad({ state: 'failed', error: err instanceof AuthError ? err : new AuthError('server') }));
    return () => {
      alive = false;
    };
  }, [isAdmin, attempt]);

  const done = useCallback((id: string, message: string) => {
    setNotice(message);
    setLoad((current) =>
      current.state === 'ready'
        ? {
            ...current,
            items: current.items.filter((i) => i.id !== id),
            overview: { ...current.overview, pendingVerifications: Math.max(0, current.overview.pendingVerifications - 1) },
          }
        : current,
    );
  }, []);

  if (status === 'loading') {
    return (
      <Page width="wide" title={t('admin.title')}>
        <p role="status" className="text-text-2">
          {t('admin.loading')}
        </p>
      </Page>
    );
  }
  if (status !== 'signedIn' || !user) return <Navigate to="/login" replace />;
  if (!isAdmin) {
    return (
      <Page width="wide" title={t('admin.title')}>
        <FormAlert>{t('admin.notAdmin')}</FormAlert>
      </Page>
    );
  }

  return (
    <Page width="wide" title={t('admin.dashboardTitle')} subtitle={t('admin.dashboardIntro')}>
      <div className="grid gap-4">
        {notice && <FormAlert tone="info">{notice}</FormAlert>}
        {load.state === 'loading' && (
          <p role="status" className="text-text-2">
            {t('admin.loading')}
          </p>
        )}
        {load.state === 'failed' && (
          <>
            <FormAlert>
              {t('admin.failed')} {errorText(load.error)}
            </FormAlert>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={buttonClass.secondary}>
              {t('admin.retry')}
            </button>
          </>
        )}
        {load.state === 'ready' && (
          <section aria-labelledby="overview-title" className="grid gap-4">
            <h2 id="overview-title" className="sr-only">
              {t('admin.overview.title')}
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat Icon={ClockIcon} label={t('admin.overview.waiting')} value={load.overview.pendingVerifications} strong={load.overview.pendingVerifications > 0} />
              <Stat Icon={StoreIcon} label={t('admin.overview.live')} value={load.overview.listingsLive} />
              <Stat Icon={QrIcon} label={t('admin.overview.pickupsToday')} value={load.overview.pickupsToday} />
              <Stat Icon={HeartIcon} label={t('admin.overview.rescued')} value={load.overview.servingsRescued} />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <WeekChart id="signups-chart" week={load.overview.week} pick="signups" />
              <WeekChart id="servings-chart" week={load.overview.week} pick="servings" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Stat Icon={BagIcon} label={t('admin.overview.buyers')} value={load.overview.accounts.buyer} />
              <Stat Icon={HandIcon} label={t('admin.overview.ngos')} value={load.overview.accounts.ngo} />
              <Stat Icon={UserIcon} label={t('admin.overview.businesses')} value={load.overview.accounts.business} />
            </div>
            <h2 className="mt-3 text-h2 font-bold">{t('admin.overview.queue')}</h2>
            <p className="-mt-2 text-text-2">{t('admin.intro')}</p>
          </section>
        )}
        {load.state === 'ready' && load.items.length === 0 && <p className="text-text-2">{t('admin.empty')}</p>}
        {load.state === 'ready' && load.items.length > 0 && (
          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            {load.items.map((item) => (
              <Application key={item.id} item={item} onDone={done} />
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}

function Application({ item, onDone }: { item: QueueItem; onDone: (id: string, message: string) => void }) {
  const { t, i18n } = useTranslation();
  const { user, updateUser } = useAuth();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const display = item.businessName || item.name;

  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      if (!(err instanceof AuthError)) console.error(err);
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  const download = () =>
    act(async () => {
      const blob = await verificationApi.downloadDocument(item.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${display.replace(/[^\p{L}\p{N}]+/gu, '-')}.${FILE_EXTENSION[blob.type] ?? 'pdf'}`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });

  const approve = () =>
    act(async () => {
      const decided = await verificationApi.approve(item.id);
      if (decided.id === user?.id) updateUser(decided);
      onDone(item.id, t('admin.approved', { name: display }));
    });

  const reject = () => {
    if (Object.keys(validateReason(reason)).length) {
      setReasonError(true);
      document.getElementById(`reason-${item.id}`)?.focus();
      return;
    }
    void act(async () => {
      const decided = await verificationApi.reject(item.id, reason.trim());
      if (decided.id === user?.id) updateUser(decided);
      onDone(item.id, t('admin.rejected', { name: display }));
    });
  };

  const submitted = item.submittedAt
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(item.submittedAt)
      )
    : null;
  const business = item.accountType === 'business';
  const darpan = !business && (item.registrationKind ?? 'darpan') === 'darpan';
  const numberLabel = business
    ? t('admin.fssai')
    : darpan
      ? t('admin.darpan')
      : t(`admin.kinds.${item.registrationKind as 'trust' | 'society' | 'section8'}`);

  return (
    <article className="rounded-card border border-border bg-card p-4">
      <h2 className="text-h2 font-bold">{display}</h2>
      <p className="text-text-2">
        {t(`auth.account.type.${item.accountType}`)} · {item.name}
      </p>
      <dl className="mt-3 grid gap-2">
        <div>
          <dt className="text-caption text-text-2">{numberLabel}</dt>
          <dd className="font-semibold break-all">{business ? item.fssaiNumber : item.registrationId}</dd>
        </div>
        <div>
          <dt className="text-caption text-text-2">{t('auth.account.email')}</dt>
          <dd className="font-semibold break-all">{item.email}</dd>
        </div>
        {item.phone && (
          <div>
            <dt className="text-caption text-text-2">{t('auth.account.phone')}</dt>
            <dd className="font-semibold">{item.phone}</dd>
          </div>
        )}
        {submitted && <dd className="text-caption text-text-2">{t('admin.submitted', { date: submitted })}</dd>}
      </dl>
      {business || darpan ? (
        <p className="mt-3">
          <a
            className={tapLinkClass}
            href={business ? 'https://foscos.fssai.gov.in/' : 'https://ngodarpan.gov.in/'}
            target="_blank"
            rel="noopener noreferrer"
          >
            {business ? t('admin.checkFssai') : t('admin.checkDarpan')}
          </a>
        </p>
      ) : (
        <div className="mt-3">
          <FormAlert tone="info">{t('admin.noDarpan')}</FormAlert>
        </div>
      )}

      <div className="mt-4 grid gap-3">
        {error && <FormAlert>{error.serverCode === 'not_pending' ? t('admin.notPending') : errorText(error)}</FormAlert>}
        <button type="button" disabled={busy} onClick={() => void download()} className={buttonClass.secondary}>
          {t('admin.download')}
        </button>
        {!rejecting ? (
          <div className="grid grid-cols-2 gap-3">
            <button type="button" disabled={busy} onClick={() => void approve()} className={buttonClass.primary}>
              {t('admin.approve')}
            </button>
            <button type="button" disabled={busy} onClick={() => setRejecting(true)} className={buttonClass.secondary}>
              {t('admin.reject')}
            </button>
          </div>
        ) : (
          <div className="grid gap-2">
            <label htmlFor={`reason-${item.id}`} className="font-semibold">
              {t('admin.reasonLabel')}
            </label>
            <textarea
              id={`reason-${item.id}`}
              rows={3}
              maxLength={500}
              value={reason}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? `reason-${item.id}-error` : undefined}
              onChange={(e) => {
                setReason(e.target.value);
                setReasonError(false);
              }}
              className="w-full rounded-control border-2 border-border-strong bg-card p-3 text-text focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-[invalid=true]:border-danger"
            />
            {reasonError && (
              <p id={`reason-${item.id}-error`} className="text-caption font-semibold text-danger">
                {t('auth.errors.reasonShort')}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <button type="button" disabled={busy} onClick={reject} className={buttonClass.primary}>
                {t('admin.confirmReject')}
              </button>
              <button type="button" disabled={busy} onClick={() => setRejecting(false)} className={buttonClass.secondary}>
                {t('admin.cancel')}
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function Stat({ Icon, label, value, strong = false }: { Icon: ComponentType<{ className?: string }>; label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-card border bg-card p-4 ${strong ? 'border-2 border-primary' : 'border-border'}`}>
      <span aria-hidden="true" className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-ink sm:inline-flex">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-h2 font-extrabold">{value}</p>
        <p className="text-caption text-text-2">{label}</p>
      </div>
    </div>
  );
}

function WeekChart({ id, week, pick }: { id: string; week: Overview['week']; pick: 'signups' | 'servings' }) {
  const { t, i18n } = useTranslation();
  const weekday = new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', timeZone: 'UTC' });
  const total = week.reduce((n, d) => n + d[pick], 0);
  return (
    <BarChart
      id={id}
      title={t(`admin.overview.${pick}Title`)}
      summary={t(`admin.overview.${pick}Total`, { count: total })}
      empty={t(`admin.overview.${pick}Empty`)}
      bars={week.map((d) => {
        const label = weekday.format(new Date(`${d.day}T00:00:00Z`));
        return { key: d.day, label, value: d[pick], srLabel: `${label}: ${d[pick]}` };
      })}
    />
  );
}
