import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../auth/context';
import { MARKET_ENABLED } from '../services/api/market';
import { UserIcon } from './icons';
import { container } from './Page';
import { Avatar } from './SideNav';
import { iconButtonClass } from './ui';

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/**
 * The top bar: the logo, and on the right who you are (your initials, to
 * your account and settings) or, signed out, Log in and the settings.
 */
export function Header() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn' && !!user;
  // With the side menu (laptops, signed in) the logo lines up with the menu;
  // otherwise with the page content below.
  const withSideMenu = MARKET_ENABLED && signedIn;

  return (
    <header className="safe-top sticky top-0 z-20 border-b border-border bg-card/85 backdrop-blur-md backdrop-saturate-150">
      <div className={`flex h-16 items-center gap-3 ${withSideMenu ? 'w-full px-4 sm:px-6 lg:px-5' : container('wide')}`}>
        <Link to="/" className={`flex min-h-touch min-w-0 items-center gap-2.5 rounded-control ${focusRing}`}>
          {/* Decorative: the name is right next to it. */}
          <img src="/logo-96.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-full bg-logo-tile shadow-card ring-1 ring-border" />
          <span className="min-w-0">
            <span className="block truncate text-title font-extrabold tracking-tight">{t('app.name')}</span>
            <span className="hidden truncate text-caption text-text-2 sm:block">{t('app.tagline')}</span>
          </span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {signedIn ? (
            <Link to="/account" aria-label={t('auth.header.account')} title={t('auth.header.account')} className={`rounded-full ${focusRing}`}>
              <Avatar name={user.businessName || user.name} small />
            </Link>
          ) : (
            <>
              {status === 'signedOut' && (
                <Link to="/login" className={`inline-flex min-h-touch items-center rounded-full bg-primary-soft px-4 font-bold text-primary-ink ${focusRing}`}>
                  {t('auth.header.logIn')}
                </Link>
              )}
              <Link to="/account" aria-label={t('auth.header.guest')} title={t('auth.header.guest')} className={`${iconButtonClass} rounded-full`}>
                <UserIcon />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
