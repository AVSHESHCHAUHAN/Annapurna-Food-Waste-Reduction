import type { AuthApi } from './auth';
import { AuthError, type AuthSession } from './types';

/**
 * Holds the signed-in session in memory only. Never in browser storage:
 * the access token lasts 15 minutes and the refresh token is an httpOnly
 * cookie, so a reload simply asks the server again (restore()).
 */
export function createSessionStore(api: Pick<AuthApi, 'refresh'>, now: () => number = Date.now) {
  let current: AuthSession | null = null;
  let refreshing: Promise<AuthSession | null> | null = null;

  /** One refresh at a time: two at once would both spend the same cookie. */
  const refreshOnce = (): Promise<AuthSession | null> => {
    refreshing ??= api
      .refresh()
      .then((session) => (current = session))
      .catch((err: unknown) => {
        if (err instanceof AuthError && err.code === 'signedOut') {
          current = null;
          return null;
        }
        throw err;
      })
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  };

  return {
    get session(): AuthSession | null {
      return current;
    },
    set(session: AuthSession): void {
      current = session;
    },
    clear(): void {
      current = null;
    },
    /** On app start: is there a session to pick up from the cookie? */
    restore: refreshOnce,
    /** A token that is still good for at least a minute, refreshed if needed. */
    async token(): Promise<string | null> {
      if (current && Date.parse(current.tokenExpiresAt) - now() > 60_000) return current.token;
      return (await refreshOnce())?.token ?? null;
    },
  };
}

export type SessionStore = ReturnType<typeof createSessionStore>;
