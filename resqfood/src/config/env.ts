/**
 * Every external service this app will eventually talk to is declared here.
 *
 * Nothing secret belongs in this file or in any EXPO_PUBLIC_* variable —
 * anything shipped to the client is readable by anyone who installs the app.
 * Keys that must stay private (AI provider secrets, payment secrets, the
 * MongoDB connection string) live on the backend; the app calls our own API
 * and the backend calls the third party.
 */

export const ENV = {
  // Our own backend (Express + MongoDB). Everything else routes through it.
  API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  API_VERSION: process.env.EXPO_PUBLIC_API_VERSION ?? 'v1',

  // Auth
  AUTH_PROVIDER: process.env.EXPO_PUBLIC_AUTH_PROVIDER ?? 'backend',
  GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  GOOGLE_ANDROID_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '',
  GOOGLE_IOS_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',

  // Product lookup for the barcode scanner (public read-only APIs are fine
  // to call directly; anything keyed goes through the backend).
  PRODUCT_API_URL: process.env.EXPO_PUBLIC_PRODUCT_API_URL ?? '',

  // Maps
  GOOGLE_MAPS_API_KEY: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '',

  // AI — the URL points at OUR backend route, never the model provider
  // directly, so the provider key is never exposed to the client.
  AI_API_URL: process.env.EXPO_PUBLIC_AI_API_URL ?? '',

  // Demo mode replaces every network call with local mock services so the
  // whole app is usable before any backend exists.
  DEMO_MODE: (process.env.EXPO_PUBLIC_DEMO_MODE ?? 'true') === 'true',
} as const;

/** True when the app has a real backend configured and demo mode is off. */
export const isLiveBackend = !ENV.DEMO_MODE && ENV.API_BASE_URL.length > 0;
