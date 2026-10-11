import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/errors.js';
import { defaultVerificationStatus } from '../utils/accounts.js';
import type { Repositories } from '../db/repositories.js';
import type { AccountType, AuthSession, StoredUser, User } from '../types/index.js';

/**
 * Accounts and sessions.
 *
 * bcrypt at cost 12: slow enough that a leaked table is not a weekend's work
 * to crack, fast enough that signing in does not feel broken on the phones
 * this app is actually used on.
 */
const BCRYPT_ROUNDS = 12;

/** Strips the hash and the push tokens. Nothing that leaves this module
 *  carries either. */
export function publicUser(stored: StoredUser): User {
  const { passwordHash, pushTokens, ...user } = stored;
  void passwordHash;
  void pushTokens;
  return user;
}

export function issueToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);
}

export function verifyToken(token: string): string {
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const sub = typeof payload === 'string' ? null : payload.sub;
    if (!sub || typeof sub !== 'string') throw new Error('no subject');
    return sub;
  } catch {
    throw ApiError.unauthorized();
  }
}

export function sessionFor(stored: StoredUser): AuthSession {
  return { token: issueToken(stored.id), user: publicUser(stored) };
}

export async function register(
  repos: Repositories,
  input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    accountType: AccountType;
    businessName?: string;
    registrationId?: string;
  }
): Promise<AuthSession> {
  const email = input.email.trim().toLowerCase();

  const existing = await repos.users.findByEmail(email);
  if (existing) {
    // Named field so the form highlights the email box rather than showing a
    // banner the user has to read to find out which input is wrong.
    throw ApiError.conflict('An account with that email already exists.', 'email');
  }

  const stored = await repos.users.create({
    name: input.name.trim(),
    email,
    passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
    phone: input.phone?.trim() || undefined,
    accountType: input.accountType,
    businessName: input.businessName?.trim() || undefined,
    registrationId: input.registrationId?.trim() || undefined,
    verificationStatus: defaultVerificationStatus(input.accountType),
    pushTokens: [],
  });

  return sessionFor(stored);
}

export async function login(
  repos: Repositories,
  email: string,
  password: string
): Promise<AuthSession> {
  const stored = await repos.users.findByEmail(email);

  /**
   * The hash is compared even when there is no account, against a throwaway
   * value. Returning early on "no such user" makes the response measurably
   * faster for unknown emails than for known ones, which is enough to
   * enumerate who has an account.
   */
  const hash = stored?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';
  const ok = await bcrypt.compare(password, hash);

  if (!stored || !stored.passwordHash || !ok) {
    throw new ApiError('That email or password is not right.', 401, 'password');
  }

  return sessionFor(stored);
}

/**
 * Finds or creates the account behind a verified Google identity.
 *
 * The caller has already checked the token with Google — this only decides
 * whether the person is new. An account created this way has no password
 * hash, which is why every password check above treats a missing hash as a
 * failure rather than as "no password needed".
 */
export async function upsertGoogleUser(
  repos: Repositories,
  profile: { email: string; name: string; avatarUrl?: string },
  accountType: AccountType = 'consumer'
): Promise<AuthSession> {
  const email = profile.email.trim().toLowerCase();
  const existing = await repos.users.findByEmail(email);
  if (existing) return sessionFor(existing);

  const stored = await repos.users.create({
    name: profile.name.trim() || email.split('@')[0] || 'There',
    email,
    passwordHash: null,
    accountType,
    avatarUrl: profile.avatarUrl,
    verificationStatus: defaultVerificationStatus(accountType),
    pushTokens: [],
  });

  return sessionFor(stored);
}
