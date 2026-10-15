import type { AuthSession, User, AccountType } from '../../types';
import { HttpError } from '../api/client';

/**
 * Demo-mode stand-in for the real auth backend.
 *
 * It behaves like a server would — rejects wrong passwords, refuses
 * duplicate emails, takes a moment to respond — so the screens exercise
 * their real loading and error paths instead of succeeding instantly.
 * None of this is real authentication and none of it leaves the device.
 */

type DemoRecord = User & { password: string };

const now = new Date().toISOString();

const demoUsers: DemoRecord[] = [
  {
    id: 'u_consumer',
    name: 'Rohit',
    email: 'consumer@demo.com',
    phone: '9876543210',
    password: 'demo1234',
    accountType: 'consumer',
    createdAt: now,
  },
  {
    id: 'u_business',
    name: 'Anil Sharma',
    email: 'business@demo.com',
    phone: '9876543211',
    password: 'demo1234',
    accountType: 'business',
    businessName: 'Sharma Restaurant',
    createdAt: now,
  },
  {
    id: 'u_ngo',
    name: 'Meena Kapoor',
    email: 'ngo@demo.com',
    phone: '9876543212',
    password: 'demo1234',
    accountType: 'ngo',
    registrationId: 'NGO-DEMO-001',
    createdAt: now,
  },
];

export const DEMO_ACCOUNTS = demoUsers.map((u) => ({
  email: u.email,
  password: u.password,
  accountType: u.accountType,
  label:
    u.accountType === 'consumer' ? 'Consumer' : u.accountType === 'business' ? 'Business' : 'NGO',
}));

const delay = (ms = 550) => new Promise((resolve) => setTimeout(resolve, ms));

function strip(record: DemoRecord): User {
  const { password, ...user } = record;
  return user;
}

function sessionFor(record: DemoRecord): AuthSession {
  return { token: `demo-token.${record.id}`, user: strip(record) };
}

export const mockAuth = {
  /**
   * Updates the signed-in user's own details.
   *
   * Email is deliberately not editable here: changing it means re-verifying
   * it, which is a backend flow, not a form field.
   */
  async updateProfile(
    userId: string,
    patch: Partial<Pick<User, 'name' | 'phone' | 'businessName' | 'registrationId'>>
  ): Promise<User> {
    await delay(500);
    const record = demoUsers.find((u) => u.id === userId);
    if (!record) throw new HttpError('That account no longer exists.', 404);
    Object.assign(record, patch);
    return strip(record);
  },

  async login(email: string, password: string): Promise<AuthSession> {
    await delay();
    const record = demoUsers.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!record) {
      throw new HttpError('No account found with that email.', 404, 'email');
    }
    if (record.password !== password) {
      throw new HttpError('That password is incorrect.', 401, 'password');
    }
    return sessionFor(record);
  },

  async register(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    accountType: AccountType;
    businessName?: string;
    registrationId?: string;
  }): Promise<AuthSession> {
    await delay(700);
    const exists = demoUsers.some((u) => u.email.toLowerCase() === input.email.trim().toLowerCase());
    if (exists) {
      throw new HttpError('An account with that email already exists.', 409, 'email');
    }
    // Same rule as the server, so demo mode cannot create what live mode refuses.
    if (input.accountType === 'business' && !input.businessName?.trim()) {
      throw new HttpError('A business account needs a business name.', 400, 'businessName');
    }
    const record: DemoRecord = {
      id: `u_${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      password: input.password,
      accountType: input.accountType,
      businessName: input.businessName?.trim() || undefined,
      registrationId: input.registrationId?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    demoUsers.push(record);
    return sessionFor(record);
  },

  async signInWithGoogle(): Promise<AuthSession> {
    await delay(800);
    // Real Google sign-in returns an ID token that our backend verifies and
    // exchanges for a session. In demo mode we hand back the consumer account.
    return sessionFor(demoUsers[0]);
  },

  async requestPasswordReset(email: string): Promise<{ sent: true }> {
    await delay();
    // Deliberately does not reveal whether the address is registered —
    // that would let anyone probe for valid accounts.
    void email;
    return { sent: true };
  },

  async me(token: string): Promise<User> {
    await delay(250);
    const id = token.replace('demo-token.', '');
    const record = demoUsers.find((u) => u.id === id);
    if (!record) throw new HttpError('Your session has expired. Please sign in again.', 401);
    return strip(record);
  },
};
