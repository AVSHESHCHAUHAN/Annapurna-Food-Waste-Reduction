import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/context';
import { useTheme } from '../theme/context';
import { MoonIcon, SunIcon, UserIcon } from './icons';
import { iconButtonClass } from './ui';

export function Header() {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const { status } = useAuth();
  const accountLabel = status === 'signedIn' ? t('auth.header.account') : t('auth.header.logIn');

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
        <div className="ml-auto flex shrink-0 gap-2">
          <Link
            to="/language"
            state={{ from: location.pathname }}
            aria-label={t('language.change')}
            title={t('language.change')}
            className={iconButtonClass}
          >
            {t('language.short')}
          </Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={theme === 'dark' ? t('theme.toLight') : t('theme.toDark')}
            title={theme === 'dark' ? t('theme.toLight') : t('theme.toDark')}
            className={iconButtonClass}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <Link to={status === 'signedIn' ? '/account' : '/login'} aria-label={accountLabel} title={accountLabel} className={iconButtonClass}>
            <UserIcon />
          </Link>
        </div>
      </div>
    </header>
  );
}
