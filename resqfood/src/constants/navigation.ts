import { Ionicons } from '@expo/vector-icons';
import type { AccountType } from '../types';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * What the app is, per account type.
 *
 * A household tracks a fridge. A restaurant moves surplus before closing. An
 * NGO collects donations. Those are three different jobs, and giving all
 * three the same five tabs made the app feel like none of them — a
 * restaurant has no use for "Scan a barcode into my kitchen", and an NGO has
 * nothing to list.
 *
 * The screens underneath are still shared; what changes is which of them a
 * role sees, what they are called, and the order they sit in. Adding a
 * fourth account type is an entry in this file.
 */

/** Every tab file that exists under `src/app/(tabs)`. */
export type TabKey = 'index' | 'food' | 'scan' | 'discover' | 'requests' | 'profile';

export type TabSpec = {
  key: TabKey;
  label: string;
  icon: IconName;
  activeIcon: IconName;
};

export type RoleNav = {
  tabs: TabSpec[];
  /**
   * The raised action in the middle of the bar. Not every role has one —
   * an NGO creates nothing, so it gets a plain four-tab bar rather than a
   * button that does not belong to it.
   */
  centre?: { label: string; icon: IconName; href: string; a11y: string };
};

export const ROLE_NAV: Record<AccountType, RoleNav> = {
  consumer: {
    tabs: [
      { key: 'index', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
      { key: 'food', label: 'My Food', icon: 'basket-outline', activeIcon: 'basket' },
      { key: 'discover', label: 'Discover', icon: 'compass-outline', activeIcon: 'compass' },
      { key: 'profile', label: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
    ],
    centre: { label: 'Scan', icon: 'scan', href: '/(tabs)/scan', a11y: 'Scan food into your kitchen' },
  },

  business: {
    tabs: [
      { key: 'index', label: 'Today', icon: 'today-outline', activeIcon: 'today' },
      { key: 'discover', label: 'Listings', icon: 'pricetags-outline', activeIcon: 'pricetags' },
      { key: 'requests', label: 'Requests', icon: 'receipt-outline', activeIcon: 'receipt' },
      { key: 'profile', label: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
    ],
    centre: { label: 'List', icon: 'add', href: '/listing/new', a11y: 'List surplus food' },
  },

  ngo: {
    tabs: [
      { key: 'index', label: 'Today', icon: 'today-outline', activeIcon: 'today' },
      { key: 'discover', label: 'Available', icon: 'heart-outline', activeIcon: 'heart' },
      { key: 'requests', label: 'Claims', icon: 'bag-check-outline', activeIcon: 'bag-check' },
      { key: 'profile', label: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
    ],
  },
};

/** Tabs that exist as files but are hidden for this role. */
export const ALL_TABS: TabKey[] = ['index', 'food', 'scan', 'discover', 'requests', 'profile'];

export function visibleTabs(accountType: AccountType): Set<TabKey> {
  const nav = ROLE_NAV[accountType];
  const keys = nav.tabs.map((t) => t.key);
  // The scan screen is a real tab file even though it is reached from the
  // raised button rather than from a tab, so it stays routable for whoever
  // has that button.
  if (nav.centre?.href === '/(tabs)/scan') keys.push('scan');
  return new Set(keys);
}
