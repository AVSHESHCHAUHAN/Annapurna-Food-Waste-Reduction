import type { AccountType } from '../types';

/**
 * Annapurna design tokens.
 *
 * Every colour, spacing step, radius and text style in the app comes from
 * here. Screens never hard-code a hex value — that is what keeps light and
 * dark mode consistent and makes a future rebrand a one-file change.
 */

export const palette = {
  // Brand
  green50: '#F0FDF4',
  green100: '#DCFCE7',
  green200: '#BBF7D0',
  green400: '#4ADE80',
  green500: '#22C55E',
  green600: '#16A34A',
  green700: '#15803D',
  green900: '#14532D',

  // Neutrals
  white: '#FFFFFF',
  ink: '#172018',
  slate400: '#9CA3AF',
  slate500: '#6B7280',
  slate200: '#E5E7EB',
  slate100: '#F1F5F1',

  // Chart series.
  //
  // Deliberately NOT the status red and green. Those two are the classic
  // red-green confusion — measured at ΔE 3.7 for deuteranopia, which is well
  // under the ΔE 8 needed to tell two series apart — so a chart drawn in them
  // is unreadable to roughly one man in twelve. The pairs below were checked
  // against protan, deutan and tritan simulation on their own surface:
  //   light  #22C55E / #9F1239 → deutan ΔE 26.0
  //   dark   #16A34A / #C2185B → deutan ΔE 9.4
  // Dark is a separately chosen pair, not a lightened copy of the light one.
  chartSavedLight: '#22C55E',
  chartWastedLight: '#9F1239',
  chartSavedDark: '#16A34A',
  chartWastedDark: '#C2185B',

  // Count badges.
  //
  // White on the status red is only about 3.3:1, which is under the 4.5:1
  // small text needs — and a badge is always small, bold and numeric. Each
  // theme gets a background and an ink chosen together instead:
  //   light  #B91C1C on white ink  → ~5.0:1
  //   dark   #F87171 on #450A0A    → ~5.8:1
  badgeLight: '#B91C1C',
  badgeDark: '#F87171',
  badgeInkDark: '#450A0A',

  // Status
  amber500: '#F59E0B',
  amber100: '#FEF3C7',
  red500: '#EF4444',
  red100: '#FEE2E2',

  // Dark surfaces
  darkBg: '#0B0F0C',
  darkCard: '#111812',
  darkBorder: '#1F2A21',
  darkText: '#F5F7F5',
} as const;

export type ThemeColors = {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  background: string;
  card: string;
  cardMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textOnPrimary: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  /** Chart series. See the note in `palette` for why these are their own pair. */
  chartSaved: string;
  chartWasted: string;
  /** Count badges — background and ink are chosen as a pair per theme. */
  badge: string;
  textOnBadge: string;
  /**
   * Ink for anything drawn over the camera feed. The viewfinder is dark
   * whatever the app theme is, so this does not flip with the theme.
   */
  textOnCamera: string;
  /** Solid ground behind the camera feed, in both themes. */
  cameraBackdrop: string;
  /** A translucent wash that sits on the primary colour, matching its ink. */
  onPrimaryWash: string;
};

export const lightColors: ThemeColors = {
  // green700, not green500. White label text on green500 measures 2.28:1,
  // which is unreadable — every primary button in the app was washy because
  // of it. green700 measures 5.02:1.
  primary: palette.green700,
  primaryDark: palette.green900,
  primarySoft: palette.green100,
  background: '#F8FAF8',
  card: palette.white,
  cardMuted: palette.slate100,
  border: palette.slate200,
  text: palette.ink,
  textSecondary: palette.slate500,
  textOnPrimary: palette.white,
  success: palette.green600,
  successSoft: palette.green100,
  warning: palette.amber500,
  warningSoft: palette.amber100,
  danger: palette.red500,
  dangerSoft: palette.red100,
  overlay: 'rgba(23, 32, 24, 0.45)',
  chartSaved: palette.chartSavedLight,
  chartWasted: palette.chartWastedLight,
  badge: palette.badgeLight,
  textOnBadge: palette.white,
  textOnCamera: palette.white,
  cameraBackdrop: '#000000',
  onPrimaryWash: 'rgba(255, 255, 255, 0.28)',
};

export const darkColors: ThemeColors = {
  primary: palette.green400,
  primaryDark: palette.green400,
  primarySoft: 'rgba(34, 197, 94, 0.16)',
  background: palette.darkBg,
  card: palette.darkCard,
  cardMuted: '#161F18',
  border: palette.darkBorder,
  text: palette.darkText,
  textSecondary: palette.slate400,
  textOnPrimary: '#04140A',
  success: palette.green400,
  successSoft: 'rgba(34, 197, 94, 0.16)',
  warning: palette.amber500,
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  danger: palette.red500,
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  overlay: 'rgba(0, 0, 0, 0.6)',
  chartSaved: palette.chartSavedDark,
  chartWasted: palette.chartWastedDark,
  badge: palette.badgeDark,
  textOnBadge: palette.badgeInkDark,
  textOnCamera: palette.white,
  cameraBackdrop: '#000000',
  // Dark mode's `textOnPrimary` is near-black, so a white wash under it would
  // put near-black text on white — the wash has to match the ink, not the
  // other theme's.
  onPrimaryWash: 'rgba(4, 20, 10, 0.22)',
};

/** 4pt spacing scale — every margin/padding in the app uses one of these. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 56,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 28,
  pill: 999,
} as const;

/**
 * Type scale. System font is used deliberately: it ships with every device,
 * needs no loading step, and renders correctly on web as well as native.
 */
export const typography = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '800' },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  h3: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  tiny: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
} as const;

/** Soft elevation. Kept subtle — heavy shadows read as dated on Android. */
export const shadow = {
  card: {
    shadowColor: '#0B3B1C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  floating: {
    shadowColor: '#0B3B1C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 8,
  },
} as const;

/** Minimum touch target, per the accessibility requirement in the brief. */
export const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
export const MIN_TOUCH = 44;


/* ------------------------------------------------------------------ */
/* Role accents                                                        */
/* ------------------------------------------------------------------ */

/**
 * A household, a restaurant and an NGO are doing completely different jobs,
 * and the app should not pretend otherwise. Each gets its own accent — the
 * one in the buttons, the tab bar and the highlights — while the neutrals,
 * the status colours and the chart series stay shared, because those carry
 * meaning rather than identity. Green still means good for everyone.
 *
 * Every pair below was measured rather than eyeballed. Label text on the
 * accent clears 4.5:1 in both modes, which is the bar for text this size:
 *   household  light 5.02:1   dark 10.86:1
 *   business   light 5.18:1   dark  8.53:1
 *   ngo        light 6.70:1   dark  7.43:1
 */
export type RoleAccent = Pick<
  ThemeColors,
  'primary' | 'primaryDark' | 'primarySoft' | 'textOnPrimary' | 'onPrimaryWash'
>;

export const ROLE_ACCENTS: Record<AccountType, { light: RoleAccent; dark: RoleAccent }> = {
  // Household — the everyday kitchen. Green, as the brand has always been.
  consumer: {
    light: {
      primary: palette.green700,
      primaryDark: palette.green900,
      primarySoft: palette.green100,
      textOnPrimary: palette.white,
      onPrimaryWash: 'rgba(255, 255, 255, 0.28)',
    },
    dark: {
      primary: palette.green400,
      primaryDark: palette.green400,
      primarySoft: 'rgba(74, 222, 128, 0.16)',
      textOnPrimary: '#04140A',
      onPrimaryWash: 'rgba(4, 20, 10, 0.22)',
    },
  },

  // Business — warm and commercial, the colour food trade already speaks in.
  business: {
    light: {
      primary: '#C2410C',
      primaryDark: '#9A3412',
      primarySoft: '#FFEDD5',
      textOnPrimary: palette.white,
      onPrimaryWash: 'rgba(255, 255, 255, 0.28)',
    },
    dark: {
      primary: '#FB923C',
      primaryDark: '#FDBA74',
      primarySoft: 'rgba(251, 146, 60, 0.16)',
      textOnPrimary: '#1A0A02',
      onPrimaryWash: 'rgba(26, 10, 2, 0.24)',
    },
  },

  // NGO — institutional blue. Deliberately the least "retail" of the three.
  ngo: {
    light: {
      primary: '#1D4ED8',
      primaryDark: '#1E3A8A',
      primarySoft: '#DBEAFE',
      textOnPrimary: palette.white,
      onPrimaryWash: 'rgba(255, 255, 255, 0.28)',
    },
    dark: {
      primary: '#60A5FA',
      primaryDark: '#93C5FD',
      primarySoft: 'rgba(96, 165, 250, 0.16)',
      textOnPrimary: '#04121F',
      onPrimaryWash: 'rgba(4, 18, 31, 0.26)',
    },
  },
};

/** The palette for a given appearance and account type. */
export function colorsFor(
  scheme: 'light' | 'dark',
  accountType: AccountType = 'consumer'
): ThemeColors {
  const base = scheme === 'light' ? lightColors : darkColors;
  return { ...base, ...ROLE_ACCENTS[accountType][scheme] };
}
