import { authApi } from './auth';
import { createSessionStore } from './session';

/** The one signed-in session of this tab, in memory (see session.ts). */
export const currentSession = createSessionStore(authApi);

/** A valid access token, or an error the screen can show. */
export async function requireToken(): Promise<string> {
  const token = await currentSession.token();
  if (!token) {
    const { AuthError } = await import('./types');
    throw new AuthError('signedOut');
  }
  return token;
}
