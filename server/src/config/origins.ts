import { env } from './env.js';

const LOCALHOST = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Whether a browser page at `origin` may call the API with the sign-in
 * cookie. Exact matches against CORS_ORIGINS; with no list (development
 * only — production refuses to start without one) only this machine.
 *
 * Never "any origin": with credentials allowed, reflecting every origin lets
 * any website act as whoever is signed in.
 */
export function isAllowedOrigin(origin: string): boolean {
  if (env.corsOrigins.length) return env.corsOrigins.includes(origin);
  return !env.isProduction && LOCALHOST.test(origin);
}
