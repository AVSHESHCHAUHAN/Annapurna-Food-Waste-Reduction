import { Ionicons } from '@expo/vector-icons';
import type { AccountType, ClaimStatus, Fulfilment, ListingKind } from '../types';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Marketplace configuration.
 *
 * There is ONE Discover screen and ONE listing screen in this app, not one
 * per account type. What changes between a household, a restaurant and an
 * NGO is data, and it lives here — so adding a fourth account type later is
 * an entry in this file rather than a fourth copy of a screen.
 */

/** A tab across the top of Discover. More than one renders a segmented control. */
export type DiscoverScope = {
  key: 'nearby' | 'mine' | 'donations';
  label: string;
  kinds: ListingKind[];
  /** Only this account's own listings. */
  ownOnly?: boolean;
  emptyTitle: string;
  emptyMessage: string;
};

export type DiscoverConfig = {
  title: string;
  subtitle: string;
  scopes: DiscoverScope[];
  /** Whether this account type can put food up. */
  canCreate: boolean;
  /** What taking a listing is called for this account type. */
  claimVerb: string;
};

export const DISCOVER_CONFIG: Record<AccountType, DiscoverConfig> = {
  consumer: {
    title: 'Food near you',
    subtitle: 'Surplus from restaurants and shops, going cheap before it is wasted',
    claimVerb: 'Reserve',
    canCreate: false,
    scopes: [
      {
        key: 'nearby',
        label: 'Nearby',
        kinds: ['sale'],
        emptyTitle: 'Nothing nearby right now',
        emptyMessage:
          'No surplus food is listed within this distance. Widen the search, or check back around closing time — that is when most of it goes up.',
      },
    ],
  },

  business: {
    title: 'Your listings',
    subtitle: 'Put surplus up for sale or donate it before it has to be thrown out',
    claimVerb: 'Reserve',
    canCreate: true,
    scopes: [
      {
        key: 'mine',
        label: 'Your listings',
        kinds: ['sale', 'donation'],
        ownOnly: true,
        emptyTitle: 'Nothing listed yet',
        emptyMessage:
          'List surplus food and it shows up for households and NGOs nearby within seconds.',
      },
      {
        key: 'nearby',
        label: 'Nearby',
        kinds: ['sale', 'donation'],
        emptyTitle: 'Nothing nearby right now',
        emptyMessage: 'No other businesses have listed food within this distance.',
      },
    ],
  },

  ngo: {
    title: 'Available to collect',
    subtitle: 'Donated and discounted surplus from businesses near you',
    claimVerb: 'Claim',
    canCreate: false,
    scopes: [
      {
        key: 'donations',
        label: 'Donated',
        kinds: ['donation'],
        emptyTitle: 'No donations right now',
        emptyMessage:
          'Nothing has been donated within this distance yet. Widening the search usually helps.',
      },
      {
        key: 'nearby',
        label: 'All listings',
        kinds: ['donation', 'sale'],
        emptyTitle: 'Nothing listed nearby',
        emptyMessage: 'No food is listed within this distance at the moment.',
      },
    ],
  },
};

export const LISTING_KINDS: Record<
  ListingKind,
  { label: string; shortLabel: string; icon: IconName }
> = {
  sale: { label: 'Discounted', shortLabel: 'Sale', icon: 'pricetag' },
  donation: { label: 'Free to collect', shortLabel: 'Donation', icon: 'heart' },
};

export const FULFILMENT: Record<
  Fulfilment,
  { label: string; shortLabel: string; icon: IconName }
> = {
  pickup: { label: 'Self pickup', shortLabel: 'Pickup', icon: 'walk' },
  delivery: { label: 'Delivery', shortLabel: 'Delivery', icon: 'bicycle' },
  // The full label does not survive a card footer alongside distance and
  // time, so the card uses the short one and the detail screen the full one.
  both: { label: 'Pickup or delivery', shortLabel: 'Pickup/delivery', icon: 'swap-horizontal' },
};

/**
 * The claim lifecycle, in order.
 *
 * `step` drives the progress tracker. `rejected` and `cancelled` sit outside
 * the sequence — they end it rather than advance it.
 */
export const CLAIM_STATUSES: Record<
  ClaimStatus,
  { label: string; description: string; icon: IconName; step: number; tone: 'pending' | 'good' | 'bad' }
> = {
  pending: {
    label: 'Requested',
    description: 'Waiting for the business to confirm.',
    icon: 'time-outline',
    step: 0,
    tone: 'pending',
  },
  accepted: {
    label: 'Confirmed',
    description: 'Confirmed. Collect it before the window closes.',
    icon: 'checkmark-circle-outline',
    step: 1,
    tone: 'good',
  },
  collected: {
    label: 'Collected',
    description: 'Collected. That food did not go in a bin.',
    icon: 'bag-check-outline',
    step: 2,
    tone: 'good',
  },
  rejected: {
    label: 'Declined',
    description: 'The business could not fulfil this one.',
    icon: 'close-circle-outline',
    step: -1,
    tone: 'bad',
  },
  cancelled: {
    label: 'Cancelled',
    description: 'You cancelled this request.',
    icon: 'remove-circle-outline',
    step: -1,
    tone: 'bad',
  },
};

/** The steps shown in the tracker, in order. */
export const CLAIM_TRACK: ClaimStatus[] = ['pending', 'accepted', 'collected'];

export const LISTING_UNITS = ['portions', 'plates', 'kg', 'g', 'L', 'packs', 'boxes', 'pcs'];
