/**
 * Build-time settings. Everything here ships inside the app, so nothing here
 * is ever secret: the app calls our server, and the server holds the keys.
 */
export const ENV = {
  /**
   * Pull-request previews run on test data inside the tab. They live on a
   * different site from the server, so its sign-in cookie can't reach them.
   */
  DEMO_MODE: import.meta.env.VITE_DEMO_MODE === 'true',
  /** Our server. Production: https://api.annapurna.my.id (set by the deploy). */
  API_URL: (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, ''),
};
