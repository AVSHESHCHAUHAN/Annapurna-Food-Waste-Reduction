import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { storage, STORAGE_KEYS } from '../lib/storage';
import { authApi } from '../services/api/auth';
import { currentSession as sessions } from '../services/api/currentSession';
import { alertsApi } from '../services/api/push';
import { AuthError, type AuthSession, type User } from '../services/api/types';
import { AuthContext, type AuthState, type AuthStatus } from './context';

/** A shared phone stops getting alerts for the person who leaves. Never stops anyone logging out. */
async function alertsOff(): Promise<void> {
  try {
    await alertsApi.turnOff();
  } catch {
    // The server forgets the device anyway once its push service says it is gone.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [attempt, setAttempt] = useState(0);

  // On start, the refresh cookie (if any) says whether this person is signed
  // in. Only asked on a device that has signed in before: everyone else is
  // simply signed out, with no request at all.
  useEffect(() => {
    let alive = true;
    if (storage.get(STORAGE_KEYS.hasSession) !== '1') {
      setStatus('signedOut');
      return;
    }
    sessions
      .restore()
      .then((session) => {
        if (!alive) return;
        setUser(session?.user ?? null);
        setStatus(session ? 'signedIn' : 'signedOut');
        if (!session) storage.set(STORAGE_KEYS.hasSession, '0');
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
    storage.set(STORAGE_KEYS.hasSession, '1');
    setUser(session.user);
    setStatus('signedIn');
  }, []);

  const signedOut = useCallback(() => {
    sessions.clear();
    storage.set(STORAGE_KEYS.hasSession, '0');
    setUser(null);
    setStatus('signedOut');
  }, []);

  const logOut = useCallback(async () => {
    await alertsOff();
    await authApi.logOut();
    signedOut();
  }, [signedOut]);

  const logOutEverywhere = useCallback(async () => {
    const token = await sessions.token();
    if (!token) throw new AuthError('signedOut');
    await alertsOff();
    await authApi.logOutEverywhere(token);
    signedOut();
  }, [signedOut]);

  const deleteAccount = useCallback(
    async (password: string) => {
      const token = await sessions.token();
      if (!token) throw new AuthError('signedOut');
      await authApi.deleteAccount(token, password);
      await alertsOff();
      signedOut();
    },
    [signedOut],
  );

  /** After the server returns a changed account (e.g. sent for verification). */
  const updateUser = useCallback((next: User) => {
    const session = sessions.session;
    if (session) sessions.set({ ...session, user: next });
    authApi.remember?.(next);
    setUser(next);
  }, []);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, user, signedIn, updateUser, logOut, logOutEverywhere, deleteAccount, retry }),
    [status, user, signedIn, updateUser, logOut, logOutEverywhere, deleteAccount, retry]
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
