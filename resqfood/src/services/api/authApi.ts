import { ENV } from '../../config/env';
import { request } from './client';
import { mockAuth } from '../mock/mockAuth';
import type { AuthSession, User, AccountType } from '../../types';

/**
 * Auth API.
 *
 * Every function checks ENV.DEMO_MODE once and routes to either the mock
 * service or the real backend. Screens import from here and never need to
 * know which one is answering — that is what makes switching the backend on
 * a one-line change instead of a rewrite.
 */

export type RegisterInput = {
  name: string;
  email: string;
  phone: string;
  password: string;
  accountType: AccountType;
  businessName?: string;
  registrationId?: string;
};

export const authApi = {
  login(email: string, password: string): Promise<AuthSession> {
    if (ENV.DEMO_MODE) return mockAuth.login(email, password);
    return request<AuthSession>('/auth/login', {
      method: 'POST',
      body: { email, password },
      anonymous: true,
    });
  },

  register(input: RegisterInput): Promise<AuthSession> {
    if (ENV.DEMO_MODE) return mockAuth.register(input);
    return request<AuthSession>('/auth/register', {
      method: 'POST',
      body: input,
      anonymous: true,
    });
  },

  /** Edits the signed-in user's own details. Email changes are not this. */
  updateProfile(
    userId: string,
    patch: Partial<Pick<User, 'name' | 'phone' | 'businessName' | 'registrationId'>>
  ): Promise<User> {
    if (ENV.DEMO_MODE) return mockAuth.updateProfile(userId, patch);
    return request<User>('/auth/me', { method: 'PATCH', body: patch });
  },

  /**
   * The app obtains a Google ID token, then hands it to our backend, which
   * verifies it with Google and issues our own session. The Google client
   * secret never exists on the device.
   */
  signInWithGoogle(idToken?: string): Promise<AuthSession> {
    if (ENV.DEMO_MODE) return mockAuth.signInWithGoogle();
    return request<AuthSession>('/auth/google', {
      method: 'POST',
      body: { idToken },
      anonymous: true,
    });
  },

  requestPasswordReset(email: string): Promise<{ sent: true }> {
    if (ENV.DEMO_MODE) return mockAuth.requestPasswordReset(email);
    return request<{ sent: true }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      anonymous: true,
    });
  },

  me(token: string): Promise<User> {
    if (ENV.DEMO_MODE) return mockAuth.me(token);
    return request<User>('/auth/me');
  },
};
