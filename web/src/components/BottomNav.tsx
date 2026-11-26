import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { useAuth } from '../auth/context';
import { ENV } from '../config/env';
import type { AccountType, User } from '../services/api/types';
import { CheckBadgeIcon, GridIcon, HeartIcon, PlusIcon, QrIcon, SearchIcon, UserIcon } from './icons';

type Item = {
  to: string;
  key: 'discover' | 'orders' | 'dashboard' | 'post' | 'support' | 'account' | 'review';
  Icon: ComponentType<{ className?: string }>;
};

const HOME: Item = { to: '/dashboard', key: 'dashboard', Icon: GridIcon };
const DISCOVER: Item = { to: '/discover', key: 'discover', Icon: SearchIcon };
const ORDERS: Item = { to: '/orders', key: 'orders', Icon: QrIcon };
const SUPPORT: Item = { to: '/support', key: 'support', Icon: HeartIcon };
const ACCOUNT: Item = { to: '/account', key: 'account', Icon: UserIcon };

/** One menu per role, from config (rule 5). Icons too: many users read little. */
export const ROLE_NAV: Record<AccountType, Item[]> = {
  buyer: [HOME, DISCOVER, ORDERS, SUPPORT, ACCOUNT],
  ngo: [HOME, DISCOVER, ORDERS, SUPPORT, ACCOUNT],
  business: [HOME, { to: '/post', key: 'post', Icon: PlusIcon }, ORDERS, ACCOUNT],
};

const ADMIN: Item = { to: '/admin', key: 'review', Icon: CheckBadgeIcon };

/** The role's menu; admins also get the admin dashboard (in place of Support, so phones keep five). */
export function navFor(user: Pick<User, 'accountType' | 'isAdmin'>): Item[] {
  const items = ROLE_NAV[user.accountType];
  if (!user.isAdmin) return items;
  return items.includes(SUPPORT) ? items.map((i) => (i === SUPPORT ? ADMIN : i)) : [...items.slice(0, -1), ADMIN, items[items.length - 1] as Item];
}

/**
 * Where a signed-in person starts: admins on the admin dashboard. Not in test
 * mode, where every account is an admin (to approve itself) and should still
 * start on its own role's home.
 */
export function homeFor(accountType: AccountType | undefined, marketEnabled: boolean, isAdmin = false): string {
  if (isAdmin && !ENV.DEMO_MODE) return '/admin';
  if (!marketEnabled || !accountType) return '/account';
  return '/dashboard';
}

/** Phones and tablets: a bar at the bottom. Laptops get the side menu instead. */
export function BottomNav() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  if (status !== 'signedIn' || !user) return null;
  return (
    <nav aria-label={t('nav.label')} className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/90 shadow-raised backdrop-blur-md backdrop-saturate-150 lg:hidden">
      <ul className="mx-auto grid max-w-md auto-cols-fr grid-flow-col">
        {navFor(user).map(({ to, key, Icon }) => (
          <li key={key}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex min-h-touch flex-col items-center justify-center gap-0.5 px-1 pt-2 pb-1.5 text-caption transition-colors ${isActive ? 'font-bold text-primary-ink' : 'font-semibold text-text-2'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span aria-hidden="true" className={`inline-flex h-7 w-14 items-center justify-center rounded-full transition-colors ${isActive ? 'bg-primary-soft' : ''}`}>
                    <Icon className="size-5" />
                  </span>
                  {t(`nav.${key}`)}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
