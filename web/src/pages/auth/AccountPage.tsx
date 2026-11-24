import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText, useSubmit } from '../../auth/useSubmit';
import { FormAlert } from '../../components/Field';
import { Preferences } from '../../components/Preferences';
import { buttonClass } from '../../components/ui';
import { MARKET_ENABLED } from '../../services/api/market';
import { Page } from '../../components/Page';
import { tapLinkClass } from './AuthCard';

export function AccountPage() {
  const { t } = useTranslation();
  const { status, user, logOut, logOutEverywhere, retry } = useAuth();
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();
  const navigate = useNavigate();
  // After logging out, the log-in screen: a clear sign that it worked.
  const leave = (action: () => Promise<void>) => async () => {
    await action();
    navigate('/login', { replace: true });
  };

  if (status === 'loading') {
    return (
      <Page width="medium" title={t('auth.account.title')}>
        <p role="status" className="text-text-2">
          {t('auth.account.loading')}
        </p>
      </Page>
    );
  }

  if (status === 'failed') {
    return (
      <Page width="medium" title={t('auth.account.title')}>
        <div className="grid max-w-md gap-4">
          <FormAlert>{t('auth.account.failed')}</FormAlert>
          <button type="button" onClick={retry} className={buttonClass.secondary}>
            {t('auth.account.retry')}
          </button>
        </div>
      </Page>
    );
  }

  // Signed out: the profile page still holds the settings (language, light
  // or dark), next to the way in.
  if (status === 'signedOut' || !user) {
    return (
      <Page width="medium" title={t('auth.account.guestTitle')} subtitle={t('auth.account.guestIntro')}>
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="grid gap-3">
            <Link to="/login" className={buttonClass.primary}>
              {t('auth.account.guestLogIn')}
            </Link>
            <Link to="/signup" className={buttonClass.secondary}>
              {t('auth.account.guestSignUp')}
            </Link>
            {MARKET_ENABLED && <MoreLinks />}
          </div>
          <Preferences />
        </div>
      </Page>
    );
  }

  return (
    <Page width="medium" title={t('auth.account.title')}>
      {/* Laptops: the account on the left, settings on the right. */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="grid gap-4">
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
          {MARKET_ENABLED && <MoreLinks />}

          {error && <FormAlert>{errorText(error)}</FormAlert>}
          <button type="button" disabled={busy} onClick={() => void run(leave(logOut))} className={buttonClass.secondary}>
            {busy ? t('auth.busy') : t('auth.account.logOut')}
          </button>
          <button type="button" disabled={busy} onClick={() => void run(leave(logOutEverywhere))} className={buttonClass.secondary}>
            {t('auth.account.logOutEverywhere')}
          </button>
        </div>
        <Preferences />
      </div>
    </Page>
  );
}

function MoreLinks() {
  const { t } = useTranslation();
  return (
    <p className="flex flex-wrap justify-center gap-4">
      <Link to="/support" className={tapLinkClass}>
        {t('nav.support')}
      </Link>
      <Link to="/pricing" className={tapLinkClass}>
        {t('pricing.link')}
      </Link>
    </p>
  );
}
