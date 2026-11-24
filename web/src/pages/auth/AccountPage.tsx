import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText, useSubmit } from '../../auth/useSubmit';
import { FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { MARKET_ENABLED } from '../../services/api/market';
import { AuthCard, linkClass } from './AuthCard';

export function AccountPage() {
  const { t } = useTranslation();
  const { status, user, logOut, logOutEverywhere, retry } = useAuth();
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();

  if (status === 'loading') {
    return (
      <AuthCard title={t('auth.account.title')}>
        <p role="status" className="text-text-2">
          {t('auth.account.loading')}
        </p>
      </AuthCard>
    );
  }

  if (status === 'failed') {
    return (
      <AuthCard title={t('auth.account.title')}>
        <div className="grid gap-4">
          <FormAlert>{t('auth.account.failed')}</FormAlert>
          <button type="button" onClick={retry} className={buttonClass.secondary}>
            {t('auth.account.retry')}
          </button>
        </div>
      </AuthCard>
    );
  }

  if (status === 'signedOut' || !user) return <Navigate to="/login" replace />;

  return (
    <AuthCard title={t('auth.account.title')}>
      <div className="grid gap-5">
        <section className="rounded-card border border-border bg-card p-4">
          <h2 className="text-h2 font-bold">{user.businessName || user.name}</h2>
          {user.businessName && <p className="text-text-2">{user.name}</p>}
          <dl className="mt-4 grid gap-3">
            <div>
              <dt className="text-caption text-text-2">{t('auth.account.typeLabel')}</dt>
              <dd className="font-semibold">{t(`auth.account.type.${user.accountType}`)}</dd>
            </div>
            <div>
              <dt className="text-caption text-text-2">{t('auth.account.email')}</dt>
              <dd className="font-semibold break-all">{user.email}</dd>
            </div>
            <div>
              <dt className="text-caption text-text-2">{t('auth.account.phone')}</dt>
              <dd className="font-semibold">{user.phone || t('auth.account.phoneNone')}</dd>
            </div>
            {user.accountType !== 'buyer' && (
              <div>
                <dt className="text-caption text-text-2">{t('auth.account.statusLabel')}</dt>
                <dd className="font-semibold">{t(`auth.account.status.${user.verificationStatus}`)}</dd>
                {user.verificationStatus === 'rejected' && user.verificationNote && (
                  <dd className="mt-1 text-danger">{t('auth.account.reason', { reason: user.verificationNote })}</dd>
                )}
              </div>
            )}
          </dl>
        </section>

        {user.accountType !== 'buyer' && (user.verificationStatus === 'unverified' || user.verificationStatus === 'rejected') && (
          <Link to="/get-verified" className={buttonClass.primary}>
            {t('auth.account.getVerified')}
          </Link>
        )}
        {user.isAdmin && (
          <Link to="/admin" className={buttonClass.secondary}>
            {t('auth.account.review')}
          </Link>
        )}
        {MARKET_ENABLED && (
          <p className="flex flex-wrap justify-center gap-4">
            <Link to="/support" className={linkClass}>
              {t('nav.support')}
            </Link>
            <Link to="/pricing" className={linkClass}>
              {t('pricing.link')}
            </Link>
          </p>
        )}

        {error && <FormAlert>{errorText(error)}</FormAlert>}
        <button type="button" disabled={busy} onClick={() => void run(logOut)} className={buttonClass.secondary}>
          {busy ? t('auth.busy') : t('auth.account.logOut')}
        </button>
        <button type="button" disabled={busy} onClick={() => void run(logOutEverywhere)} className={buttonClass.secondary}>
          {t('auth.account.logOutEverywhere')}
        </button>
      </div>
    </AuthCard>
  );
}
