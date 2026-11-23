import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from '../services/api/auth';
import { createSessionStore } from '../services/api/session';
import { AuthError, type AuthSession, type User } from '../services/api/types';
import { AuthContext, type AuthState, type AuthStatus } from './context';

const sessions = createSessionStore(authApi);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [attempt, setAttempt] = useState(0);

  // On start, the refresh cookie (if any) says whether this person is signed in.
  useEffect(() => {
    let alive = true;
    sessions
      .restore()
      .then((session) => {
        if (!alive) return;
        setUser(session?.user ?? null);
        setStatus(session ? 'signedIn' : 'signedOut');
      })
      .catch(() => {
        if (alive) setStatus('failed');
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const signedIn = useCallback((session: AuthSession) => {
    sessions.set(session);
    setUser(session.user);
    setStatus('signedIn');
  }, []);

  const signedOut = useCallback(() => {
    sessions.clear();
    setUser(null);
    setStatus('signedOut');
  }, []);

  const logOut = useCallback(async () => {
    await authApi.logOut();
    signedOut();
  }, [signedOut]);

  const logOutEverywhere = useCallback(async () => {
    const token = await sessions.token();
    if (!token) throw new AuthError('signedOut');
    await authApi.logOutEverywhere(token);
    signedOut();
  }, [signedOut]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, user, signedIn, logOut, logOutEverywhere, retry }),
    [status, user, signedIn, logOut, logOutEverywhere, retry]
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
