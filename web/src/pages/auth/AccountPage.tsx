import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText, useSubmit } from '../../auth/useSubmit';
import { useState } from 'react';
import { FormAlert, PasswordField } from '../../components/Field';
import { BagIcon, CheckBadgeIcon, ClockIcon, GridIcon, HandIcon, HeartIcon, PlusIcon, PotIcon, QrIcon, SearchIcon, StoreIcon } from '../../components/icons';
import { Badge } from '../../components/market';
import { FoodAlerts } from '../../components/FoodAlerts';
import { Preferences } from '../../components/Preferences';
import { Avatar } from '../../components/SideNav';
import { buttonClass } from '../../components/ui';
import { MARKET_ENABLED } from '../../services/api/market';
import type { AccountType } from '../../services/api/types';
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
          <section aria-labelledby="who" className="card p-5">
            <div className="flex items-center gap-4">
              <Avatar name={user.businessName || user.name} />
              <div className="min-w-0">
                <h2 id="who" className="text-h2 font-bold break-words">
                  {user.businessName || user.name}
                </h2>
                {user.businessName && <p className="text-text-2">{user.name}</p>}
                <div className="mt-1 flex flex-wrap gap-2">
                  <Badge tone="neutral">{t(`auth.account.type.${user.accountType}`)}</Badge>
                  {user.isAdmin && <Badge tone="neutral">{t('auth.account.adminBadge')}</Badge>}
                </div>
              </div>
            </div>
            <dl className="mt-4 grid gap-3 border-t border-border pt-4">
              <div>
                <dt className="text-caption text-text-2">{t('auth.account.email')}</dt>
                <dd className="font-semibold break-all">{user.email}</dd>
              </div>
              <div>
                <dt className="text-caption text-text-2">{t('auth.account.phone')}</dt>
                <dd className="font-semibold">{user.phone || t('auth.account.phoneNone')}</dd>
              </div>
            </dl>
          </section>

          {user.accountType !== 'buyer' && <Verification />}

          {MARKET_ENABLED && (
            <nav aria-labelledby="shortcuts-title" className="overflow-hidden card">
              <h2 id="shortcuts-title" className="px-5 pt-4 pb-1 text-title font-bold">
                {t('auth.account.shortcuts')}
              </h2>
              <ul className="divide-y divide-border">
                {[...SHORTCUTS[user.accountType], ...(user.isAdmin ? [ADMIN_SHORTCUT] : []), ...EVERYONE].map(({ to, key, Icon }) => (
                  <li key={to}>
                    <Link to={to} className="flex min-h-touch items-center gap-3 px-5 py-3 font-semibold hover:bg-muted">
                      <Icon className="size-5 shrink-0 text-primary-ink" />
                      <span className="min-w-0 flex-1">{t(key)}</span>
                      <span aria-hidden="true" className="text-text-2">
                        ›
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {error && <FormAlert>{errorText(error)}</FormAlert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" disabled={busy} onClick={() => void run(leave(logOut))} className={buttonClass.secondary}>
              {busy ? t('auth.busy') : t('auth.account.logOut')}
            </button>
            <button type="button" disabled={busy} onClick={() => void run(leave(logOutEverywhere))} className={buttonClass.secondary}>
              {t('auth.account.logOutEverywhere')}
            </button>
          </div>
          <DeleteAccount />
        </div>
        <div className="grid gap-6">
          <Preferences />
          {MARKET_ENABLED && <FoodAlerts />}
        </div>
      </div>
    </Page>
  );
}

type Shortcut = {
  to: string;
  key: 'auth.account.links.listings' | 'nav.post' | 'orders.titleBusiness' | 'business.profile.link' | 'donate.cta.button' | 'auth.account.links.orders' | 'nav.discover' | 'auth.account.review' | 'nav.support' | 'pricing.link' | 'recipes.link';
  Icon: typeof GridIcon;
};
/** Where each role goes most, one tap from the profile (rule 5: config). */
const SHORTCUTS: Record<AccountType, Shortcut[]> = {
  business: [
    { to: '/dashboard', key: 'auth.account.links.listings', Icon: GridIcon },
    { to: '/post', key: 'nav.post', Icon: PlusIcon },
    { to: '/orders', key: 'orders.titleBusiness', Icon: QrIcon },
    { to: '/business/profile', key: 'business.profile.link', Icon: StoreIcon },
  ],
  ngo: [
    { to: '/orders', key: 'auth.account.links.orders', Icon: QrIcon },
    { to: '/discover', key: 'nav.discover', Icon: SearchIcon },
  ],
  buyer: [
    { to: '/orders', key: 'auth.account.links.orders', Icon: BagIcon },
    { to: '/discover', key: 'nav.discover', Icon: SearchIcon },
    { to: '/donate', key: 'donate.cta.button', Icon: HandIcon },
  ],
};
const ADMIN_SHORTCUT: Shortcut = { to: '/admin', key: 'auth.account.review', Icon: CheckBadgeIcon };
const EVERYONE: Shortcut[] = [
  { to: '/recipes', key: 'recipes.link', Icon: PotIcon },
  { to: '/support', key: 'nav.support', Icon: HeartIcon },
  { to: '/pricing', key: 'pricing.link', Icon: StoreIcon },
];

/** Where a business or NGO stands, and the one next step. */
function Verification() {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user) return null;
  const status = user.verificationStatus;
  const tone = {
    verified: 'border-primary bg-primary-soft text-primary-ink',
    pending: 'border-warn bg-warn-soft text-warn',
    rejected: 'border-urgent bg-urgent-soft text-urgent',
    unverified: 'border-border-strong bg-card text-text',
  }[status];
  return (
    <section aria-labelledby="verification-title" className={`grid gap-2 rounded-card border-2 p-5 ${tone}`}>
      <h2 id="verification-title" className="text-caption font-semibold">
        {t('auth.account.statusLabel')}
      </h2>
      <p className="flex items-center gap-2 font-bold">
        {status === 'verified' && <CheckBadgeIcon className="size-5 shrink-0" />}
        {status === 'pending' && <ClockIcon className="size-5 shrink-0" />}
        {t(`auth.account.status.${status}`)}
      </p>
      {status === 'rejected' && user.verificationNote && <p>{t('auth.account.reason', { reason: user.verificationNote })}</p>}
      {(status === 'unverified' || status === 'rejected') && (
        <Link to="/get-verified" className={`${buttonClass.primary} mt-1`}>
          {t('auth.account.getVerified')}
        </Link>
      )}
    </section>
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

/** "Delete my account": explained first, then the password again, then gone for good. */
function DeleteAccount() {
  const { t } = useTranslation();
  const { deleteAccount } = useAuth();
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${buttonClass.secondary} text-danger`}>
        {t('auth.account.delete.open')}
      </button>
    );
  }
  return (
    <section aria-labelledby="delete-title" className="grid gap-3 rounded-card border-2 border-danger bg-card p-4">
      <h2 id="delete-title" className="text-title font-bold text-danger">
        {t('auth.account.delete.title')}
      </h2>
      <p>{t('auth.account.delete.intro')}</p>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await deleteAccount(password);
            navigate('/', { replace: true });
          });
        }}
      >
        <PasswordField id="delete-password" label={t('auth.account.delete.password')} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <FormAlert>{errorText(error)}</FormAlert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="submit" disabled={busy || !password} className={`${buttonClass.primary} bg-danger`}>
            {busy ? t('auth.busy') : t('auth.account.delete.confirm')}
          </button>
          <button type="button" disabled={busy} onClick={() => setOpen(false)} className={buttonClass.secondary}>
            {t('auth.account.delete.cancel')}
          </button>
        </div>
      </form>
    </section>
  );
}
