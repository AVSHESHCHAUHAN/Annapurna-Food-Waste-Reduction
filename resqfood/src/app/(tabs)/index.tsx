import React from 'react';
import { useAuthStore } from '../../store/authStore';
import { HouseholdHome } from '../../components/home/HouseholdHome';
import { BusinessHome } from '../../components/home/BusinessHome';
import { NgoHome } from '../../components/home/NgoHome';
import type { AccountType } from '../../types';

/**
 * Home, per account type.
 *
 * These are genuinely different screens rather than one screen with three
 * sets of labels, because the three jobs have nothing in common: a household
 * is looking at a fridge, a restaurant at a closing window, an NGO at a
 * collection route. The shared pieces underneath — the stores, the cards,
 * the design tokens — are still shared.
 */
const HOMES: Record<AccountType, () => React.JSX.Element> = {
  consumer: HouseholdHome,
  business: BusinessHome,
  ngo: NgoHome,
};

export default function HomeTab() {
  const accountType = useAuthStore((s) => s.user?.accountType) ?? 'consumer';
  const Home = HOMES[accountType];
  return <Home />;
}
