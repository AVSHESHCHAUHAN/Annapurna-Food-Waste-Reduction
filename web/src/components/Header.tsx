import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../auth/context';
import { UserIcon } from './icons';
import { iconButtonClass } from './ui';

/** Logo and one button: the profile page, which also holds language and light/dark. */
export function Header() {
  const { t } = useTranslation();
  const { status } = useAuth();
  const profileLabel = status === 'signedIn' ? t('auth.header.account') : t('auth.header.guest');

  return (
    <header className="safe-top sticky top-0 z-10 border-b border-border bg-bg">
      <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          {/* Decorative: the name is right next to it. */}
          <img src="/logo-96.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-control border border-border bg-logo-tile" />
          <span className="min-w-0">
            <span className="block truncate text-h2 font-extrabold">{t('app.name')}</span>
            <span className="block truncate text-caption text-text-2">{t('app.tagline')}</span>
          </span>
        </Link>
        <Link to="/account" aria-label={profileLabel} title={profileLabel} className={`${iconButtonClass} ml-auto shrink-0`}>
          <UserIcon />
        </Link>
      </div>
    </header>
  );
}
