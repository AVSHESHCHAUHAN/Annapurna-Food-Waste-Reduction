import { ENV } from '../../config/env';
import { createDemoAuthApi } from './demo';
import { request } from './http';
import type { AuthSession, SignUpInput, User } from './types';

/** Everything the app can ask the server about accounts. */
export type AuthApi = {
  /** Sends a code to the address. The answer is the same whether or not it already has an account. */
  signUp(input: SignUpInput): Promise<void>;
  verifyEmail(email: string, code: string): Promise<AuthSession>;
  resendCode(email: string): Promise<void>;
  logIn(email: string, password: string): Promise<AuthSession>;
  forgotPassword(email: string): Promise<void>;
  /** Signs in, and signs every other device out. */
  resetPassword(email: string, code: string, password: string): Promise<AuthSession>;
  /** Uses the httpOnly cookie to get a fresh session. */
  refresh(): Promise<AuthSession>;
  logOut(): Promise<void>;
  logOutEverywhere(token: string): Promise<void>;
  /** Erases the account for good; needs the password again. */
  deleteAccount(token: string, password: string): Promise<void>;
  /** Test mode only: keep an account change (e.g. verified) across a reload. */
  remember?(user: User): void;
};

export const realAuthApi: AuthApi = {
  signUp: (input) => request('/v1/auth/register', { body: input }),
  verifyEmail: (email, code) => request('/v1/auth/verify-email', { body: { email, code } }),
  resendCode: (email) => request('/v1/auth/resend-code', { body: { email } }),
  logIn: (email, password) => request('/v1/auth/login', { body: { email, password } }),
  forgotPassword: (email) => request('/v1/auth/forgot-password', { body: { email } }),
  resetPassword: (email, code, password) => request('/v1/auth/reset-password', { body: { email, code, password } }),
  refresh: () => request('/v1/auth/refresh'),
  logOut: () => request('/v1/auth/logout'),
  logOutEverywhere: (token) => request('/v1/auth/logout-all', { token }),
  deleteAccount: (token, password) => request('/v1/account/delete', { body: { password }, token }),
};

/** Rule 2: screens call this, never fetch. Test mode swaps in test data. */
export const authApi: AuthApi = ENV.DEMO_MODE ? createDemoAuthApi() : realAuthApi;
