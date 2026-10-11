import { create } from 'zustand';
import { authApi, type RegisterInput } from '../services/api/authApi';
import { secureStorage } from '../services/storage/secureStorage';
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '../constants/storageKeys';
import type { User, AuthSession } from '../types';

type AuthState = {
  user: User | null;
  token: string | null;
  /** True until the stored session has been checked on app start. */
  initialising: boolean;
  /** True while a sign-in / sign-up request is in flight. */
  submitting: boolean;
  error: string | null;
  /** Set when the failure belongs to one specific field. */
  errorField: string | null;

  restore: () => Promise<void>;
  login: (email: string, password: string) => Promise<boolean>;
  register: (input: RegisterInput) => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateProfile: (
    patch: Partial<Pick<User, 'name' | 'phone' | 'businessName' | 'registrationId'>>
  ) => Promise<boolean>;
  clearError: () => void;
};

export const useAuthStore = create<AuthState>((set) => {
  async function persist(session: AuthSession) {
    await secureStorage.set(AUTH_TOKEN_KEY, session.token);
    await secureStorage.set(AUTH_USER_KEY, JSON.stringify(session.user));
  }

  async function runAuth(fn: () => Promise<AuthSession>): Promise<boolean> {
    set({ submitting: true, error: null, errorField: null });
    try {
      const session = await fn();
      await persist(session);
      set({ user: session.user, token: session.token, submitting: false });
      return true;
    } catch (err) {
      const e = err as { message?: string; field?: string };
      set({
        submitting: false,
        error: e.message ?? 'Something went wrong. Please try again.',
        errorField: e.field ?? null,
      });
      return false;
    }
  }

  return {
    user: null,
    token: null,
    initialising: true,
    submitting: false,
    error: null,
    errorField: null,

    /**
     * Reads the saved session on launch. The cached user is shown
     * immediately so the app does not flash a sign-in screen, then the
     * token is revalidated in the background.
     */
    async restore() {
      try {
        const token = await secureStorage.get(AUTH_TOKEN_KEY);
        if (!token) {
          set({ initialising: false });
          return;
        }
        const cached = await secureStorage.get(AUTH_USER_KEY);
        if (cached) {
          set({ user: JSON.parse(cached) as User, token });
        }
        const fresh = await authApi.me(token);
        set({ user: fresh, token, initialising: false });
      } catch {
        // Token rejected or unreadable — clear it and start signed out.
        await secureStorage.remove(AUTH_TOKEN_KEY);
        await secureStorage.remove(AUTH_USER_KEY);
        set({ user: null, token: null, initialising: false });
      }
    },

    login: (email, password) => runAuth(() => authApi.login(email, password)),
    register: (input) => runAuth(() => authApi.register(input)),
    signInWithGoogle: () => runAuth(() => authApi.signInWithGoogle()),

    async updateProfile(patch) {
      const { user, token } = useAuthStore.getState();
      if (!user || !token) return false;
      try {
        const updated = await authApi.updateProfile(user.id, patch);
        // Persisted as well as set, so the change survives a restart rather
        // than reverting to the stored copy on next launch.
        await secureStorage.set(AUTH_USER_KEY, JSON.stringify(updated));
        set({ user: updated, error: null, errorField: null });
        return true;
      } catch (err) {
        set({ error: (err as Error).message });
        return false;
      }
    },

    async logout() {
      await secureStorage.remove(AUTH_TOKEN_KEY);
      await secureStorage.remove(AUTH_USER_KEY);
      set({ user: null, token: null, error: null, errorField: null });
    },

    clearError: () => set({ error: null, errorField: null }),
  };
});
