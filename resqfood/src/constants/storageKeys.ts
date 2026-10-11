/** Every AsyncStorage key the app uses, declared in one place. */
export const ONBOARDING_KEY = 'resqfood.onboarding-complete';
export const AUTH_TOKEN_KEY = 'resqfood.auth-token';
export const AUTH_USER_KEY = 'resqfood.auth-user';
export const THEME_KEY = 'resqfood.theme-preference';
export const SETTINGS_KEY = 'resqfood.settings';
export const NOTIFICATIONS_READ_KEY = 'resqfood.notifications-read';

/** Demo-mode data, cleared together by "reset demo data" in settings. */
export const DEMO_KEY_PREFIXES = [
  'resqfood.demo-inventory.',
  'resqfood.demo-activity.',
  'resqfood.demo-listings',
  'resqfood.demo-claims',
];
