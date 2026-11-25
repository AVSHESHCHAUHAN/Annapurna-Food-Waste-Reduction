import { AuthError, type AuthSession, type SignUpInput, type User } from './types';
import type { AuthApi } from './auth';
import { demoStore } from './demoStore';

/** Test mode only (pull-request previews): the code is always this. */
export const DEMO_CODE = '123456';

type Account = { user: User; password: string };

/**
 * The same rules as the server, on test data kept in this tab only.
 * Nothing is sent anywhere; a reload forgets everything.
 */
export function createDemoAuthApi(delayMs = 300): AuthApi {
  const STORE = 'annapurna.demo.auth';
  const saved = demoStore.load<{ accounts: [string, Account][]; current: AuthSession | null }>(STORE);
  const accounts = new Map<string, Account>(saved?.accounts ?? []);
  let current: AuthSession | null = saved?.current ?? null;
  const save = () => demoStore.save(STORE, { accounts: [...accounts.entries()], current });
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const key = (email: string) => email.trim().toLowerCase();

  const start = (account: Account): AuthSession => {
    current = {
      token: `demo-${crypto.randomUUID()}`,
      tokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      user: account.user,
    };
    save();
    return current;
  };

  const checkCode = (code: string) => {
    if (code.trim() !== DEMO_CODE) throw new AuthError('codeInvalid', 'code');
  };

  return {
    async signUp(input: SignUpInput) {
      await wait();
      const existing = accounts.get(key(input.email));
      // Like the server: a confirmed account is never overwritten, and the
      // answer is the same either way.
      if (existing?.user.emailVerified) return;
      accounts.set(key(input.email), {
        password: input.password,
        user: {
          id: crypto.randomUUID(),
          name: input.name,
          email: key(input.email),
          phone: input.phone,
          accountType: input.accountType,
          businessName: input.businessName,
          verificationStatus: 'unverified',
          emailVerified: false,
          // Test mode: every account may open the admin queue, so the whole
          // flow can be tried in a preview. The real server decides for real.
          isAdmin: true,
          language: input.language,
          createdAt: new Date().toISOString(),
        },
      });
      save();
    },

    async verifyEmail(email, code) {
      await wait();
      const account = accounts.get(key(email));
      checkCode(code);
      if (!account) throw new AuthError('codeInvalid', 'code');
      account.user = { ...account.user, emailVerified: true };
      return start(account);
    },

    async resendCode() {
      await wait();
    },

    async logIn(email, password) {
      await wait();
      const account = accounts.get(key(email));
      if (!account || account.password !== password) throw new AuthError('wrongPassword');
      if (!account.user.emailVerified) throw new AuthError('emailUnverified');
      return start(account);
    },

    async forgotPassword() {
      await wait();
    },

    async resetPassword(email, code, password) {
      await wait();
      checkCode(code);
      const account = accounts.get(key(email));
      if (!account) throw new AuthError('codeInvalid', 'code');
      account.password = password;
      account.user = { ...account.user, emailVerified: true };
      return start(account);
    },

    async refresh() {
      await wait();
      if (!current) throw new AuthError('signedOut');
      return current;
    },

    async logOut() {
      await wait();
      current = null;
      save();
    },

    async logOutEverywhere() {
      await wait();
      current = null;
      save();
    },

    async deleteAccount(_token, password) {
      await wait();
      const account = current ? accounts.get(key(current.user.email)) : undefined;
      if (!account || account.password !== password) throw new AuthError('wrongPassword', 'password');
      accounts.delete(key(account.user.email));
      current = null;
      save();
    },

    remember(user) {
      const account = accounts.get(key(user.email));
      if (account) account.user = user;
      if (current && current.user.id === user.id) current = { ...current, user };
      save();
    },
  };
}
