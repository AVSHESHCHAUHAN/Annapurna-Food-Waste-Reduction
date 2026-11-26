import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';
import { useAuth } from '../auth/context';
import type { AccountType } from '../services/api/types';
import { navFor } from './BottomNav';
import { CheckBadgeIcon } from './icons';

/** The one action each role is here for, kept in sight on laptops (rule 5: config, not per-role screens). */
const ROLE_CTA: Partial<Record<AccountType, { to: string; title: 'nav.ctaTitle'; label: 'nav.post' }>> = {
  business: { to: '/post', title: 'nav.ctaTitle', label: 'nav.post' },
};

/** Initials in a circle: we keep no profile photos. */
export function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase() ?? '')
    .join('');
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-extrabold text-primary-ink ${small ? 'size-11 text-body' : 'size-12 text-title'}`}
    >
      {initials}
    </span>
  );
}

/** Laptops: the menu on the left, with who is signed in. Phones use the bottom bar. */
export function SideNav() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  if (status !== 'signedIn' || !user) return null;
  const name = user.businessName || user.name;
  const cta = ROLE_CTA[user.accountType];

  return (
    <aside className="hidden w-64 shrink-0 border-r border-border bg-card/60 lg:block">
      <div className="sticky top-20 flex flex-col gap-6 p-5">
        <div className="flex items-center gap-3">
          <Avatar name={name} />
          <div className="min-w-0">
            <p className="truncate font-bold">{name}</p>
            <p className="flex items-center gap-1 text-caption text-text-2">
              {user.verificationStatus === 'verified' && <CheckBadgeIcon className="size-4 text-primary" />}
              {user.verificationStatus === 'verified' ? t('nav.verified') : t(`auth.account.type.${user.accountType}`)}
            </p>
          </div>
        </div>
        <nav aria-label={t('nav.label')}>
          <ul className="grid gap-1">
            {navFor(user).map(({ to, key, Icon }) => (
              <li key={key}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    `flex min-h-touch items-center gap-3 rounded-control px-3 font-semibold transition-colors ${isActive ? 'bg-primary-soft font-bold text-primary-ink' : 'text-text-2 hover:bg-muted hover:text-text'}`
                  }
                >
                  <Icon className="size-5" />
                  {t(`nav.${key}`)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {cta && (
          <div className="rounded-card bg-hero p-4 text-on-hero shadow-raised">
            <p className="font-bold">{t(cta.title)}</p>
            <Link to={cta.to} className="mt-3 inline-flex min-h-touch w-full items-center justify-center rounded-control bg-on-hero px-4 font-bold text-hero active:opacity-80">
              {t(cta.label)}
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}

