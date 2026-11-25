import { createContext, useContext } from 'react';
import type { AuthSession, User } from '../services/api/types';

/** loading, failed (could not ask the server) and signed out are different states (rule 9). */
export type AuthStatus = 'loading' | 'signedIn' | 'signedOut' | 'failed';

export type AuthState = {
  status: AuthStatus;
  user: User | null;
  /** After sign-up, log-in or reset: the server answered with a session. */
  signedIn(session: AuthSession): void;
  updateUser(user: User): void;
  /** Throws if the server could not be told: the person stays signed in. */
  logOut(): Promise<void>;
  logOutEverywhere(): Promise<void>;
  /** Erases the account (password needed again), then signs out here. */
  deleteAccount(password: string): Promise<void>;
  /** Ask the server again after a failed start. */
  retry(): void;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth() used outside <AuthProvider>');
  return state;
}
