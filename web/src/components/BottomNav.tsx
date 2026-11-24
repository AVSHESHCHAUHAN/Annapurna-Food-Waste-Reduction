import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useAuth } from '../auth/context';
import type { AccountType } from '../services/api/types';

type Item = { to: string; key: 'discover' | 'orders' | 'dashboard' | 'post' | 'support' | 'account' | 'review' };

/** One menu per role, from config (rule 5). */
export const ROLE_NAV: Record<AccountType, Item[]> = {
  buyer: [
    { to: '/discover', key: 'discover' },
    { to: '/orders', key: 'orders' },
    { to: '/support', key: 'support' },
    { to: '/account', key: 'account' },
  ],
  ngo: [
    { to: '/discover', key: 'discover' },
    { to: '/orders', key: 'orders' },
    { to: '/support', key: 'support' },
    { to: '/account', key: 'account' },
  ],
  business: [
    { to: '/dashboard', key: 'dashboard' },
    { to: '/post', key: 'post' },
    { to: '/orders', key: 'orders' },
    { to: '/account', key: 'account' },
  ],
};

/** Where a signed-in person starts. */
export function homeFor(accountType: AccountType | undefined, marketEnabled: boolean): string {
  if (!marketEnabled || !accountType) return '/account';
  return accountType === 'business' ? '/dashboard' : '/discover';
}

export function BottomNav() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  if (status !== 'signedIn' || !user) return null;
  return (
    <nav aria-label={t('nav.label')} className="safe-bottom fixed inset-x-0 bottom-0 z-10 border-t border-border bg-bg">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ROLE_NAV[user.accountType].map((item) => (
          <li key={item.key}>
            <NavLink
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-touch flex-col items-center justify-center px-1 py-2 text-caption font-semibold ${isActive ? 'text-primary-ink' : 'text-text-2'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span aria-hidden="true" className={`mb-0.5 h-1 w-8 rounded-full ${isActive ? 'bg-primary' : 'bg-transparent'}`} />
                  {t(`nav.${item.key}`)}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
