import bcrypt from 'bcryptjs';
import type { Repositories } from '../db/repositories.js';
import type { AccountType, Language, StoredUser } from '../types/index.js';
import { defaultVerificationStatus } from '../utils/accounts.js';
import { ApiError } from '../utils/errors.js';
import { checkCode, sendCode } from './codes.js';
import { composeEmail, type Mailer } from './email/index.js';

export { publicUser } from '../utils/accounts.js';

/**
 * Accounts: sign-up with an emailed code, sign-in, password reset.
 *
 * bcrypt at cost 12: slow enough that a leaked table is not a weekend's work
 * to crack, fast enough that signing in does not feel broken on the phones
 * this app is actually used on.
 *
 * Nothing here tells a caller whether an email address has an account: the
 * routes answer sign-up, resend and forgot-password identically either way.
 */
const BCRYPT_ROUNDS = 12;

/** Compared against when there is no account, so "no such user" takes as
 *  long as "wrong password". */
export const NO_ACCOUNT_HASH = '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';

export type AuthDeps = { repos: Repositories; mailer: Mailer; now: () => Date };

export type SignUpInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  accountType: AccountType;
  businessName?: string;
  registrationId?: string;
  language: Language;
};

export const codeRejected = () =>
  new ApiError(
    'That code is wrong or has expired. Check the latest email, or ask for a new code.',
    400,
    'code',
    'code_invalid'
  );

const isDuplicateKey = (err: unknown) =>
  typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;

/**
 * Starts a sign-up. Always ends the same way for the caller ("check your
 * email"); what actually happens depends on the address:
 *  - new: the account is created unverified and a code is sent
 *  - known but never verified: whoever signs up now replaces the details,
 *    because nobody has proved the address yet, and a new code is sent
 *  - known and verified: nothing changes; the owner gets an "you already
 *    have an account" email instead of a code
 */
export async function startSignUp(deps: AuthDeps, input: SignUpInput): Promise<void> {
  const email = input.email.trim().toLowerCase();
  // Hashed first, on every path, so a known address does not answer faster.
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const details = {
    name: input.name.trim(),
    passwordHash,
    phone: input.phone?.trim() || undefined,
    accountType: input.accountType,
    businessName: input.businessName?.trim() || undefined,
    registrationId: input.registrationId?.trim() || undefined,
    language: input.language,
    verificationStatus: defaultVerificationStatus(input.accountType),
  };

  const existing = await deps.repos.users.findByEmail(email);

  if (existing?.emailVerified) {
    await deps.mailer.send(composeEmail('account_exists', email, existing.language));
    return;
  }

  if (existing) {
    const replaced = await deps.repos.users.replaceUnverified(existing.id, details);
    // Null: the owner verified in the meantime. Their account stands.
    if (replaced) await sendCode(deps, replaced, 'verify_email');
    return;
  }

  let created: StoredUser;
  try {
    created = await deps.repos.users.create({
      ...details,
      email,
      emailVerified: false,
      tokenVersion: 0,
      pushTokens: [],
    });
  } catch (err) {
    // Two sign-ups for one new address at the same moment: the other won.
    if (isDuplicateKey(err)) return;
    throw err;
  }
  await sendCode(deps, created, 'verify_email');
}

/** Finishes sign-up. Returns the verified account, ready for a session. */
export async function verifyEmail(deps: AuthDeps, email: string, code: string): Promise<StoredUser> {
  const user = await deps.repos.users.findByEmail(email);
  const ok = user && !user.emailVerified ? await checkCode(deps, user.id, 'verify_email', code) : false;
  if (!user || !ok) throw codeRejected();

  const verified = await deps.repos.users.markEmailVerified(user.id);
  if (!verified) throw codeRejected();
  return verified;
}

/** Sends another sign-up code, if there is an unverified account to send it to. */
export async function resendVerification(deps: AuthDeps, email: string): Promise<void> {
  const user = await deps.repos.users.findByEmail(email);
  if (user && !user.emailVerified) await sendCode(deps, user, 'verify_email');
}

export async function login(deps: AuthDeps, email: string, password: string): Promise<StoredUser> {
  const stored = await deps.repos.users.findByEmail(email);

  // The hash is compared even when there is no account (see NO_ACCOUNT_HASH).
  const ok = await bcrypt.compare(password, stored?.passwordHash ?? NO_ACCOUNT_HASH);
  if (!stored || !stored.passwordHash || !ok) {
    throw new ApiError('That email or password is not right.', 401, 'password');
  }

  if (!stored.emailVerified) {
    // Only reachable with the right password, so it reveals nothing new.
    await sendCode(deps, stored, 'verify_email');
    throw new ApiError(
      // True whether or not a new email went out (one per minute at most).
      'Please verify your email first: enter the code we emailed you, or ask for a new one.',
      403,
      'email',
      'email_unverified'
    );
  }

  return stored;
}

export async function requestPasswordReset(deps: AuthDeps, email: string): Promise<void> {
  const user = await deps.repos.users.findByEmail(email);
  if (user) await sendCode(deps, user, 'reset_password');
}

/**
 * Sets a new password with an emailed code. Also verifies the address (the
 * code proved it) and signs the account out everywhere.
 */
export async function resetPassword(
  deps: AuthDeps,
  email: string,
  code: string,
  newPassword: string
): Promise<StoredUser> {
  const user = await deps.repos.users.findByEmail(email);
  const ok = user ? await checkCode(deps, user.id, 'reset_password', code) : false;
  if (!user || !ok) throw codeRejected();

  const updated = await deps.repos.users.setPassword(user.id, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
  if (!updated) throw codeRejected();
  await deps.repos.sessions.revokeAllForUser(user.id, deps.now().toISOString());
  // Signed out everywhere, so a lost phone stops getting this person's alerts too.
  await deps.repos.push.removeForUser(user.id);
  return updated;
}

/**
 * Finds or creates the account behind a verified Google identity.
 *
 * The caller has already checked the token with Google. If an unverified
 * account exists for the address, someone else may have chosen its password:
 * `verifyViaGoogle` clears it in the same guarded update that verifies it.
 */
export async function upsertGoogleUser(
  deps: AuthDeps,
  profile: { email: string; name: string; avatarUrl?: string },
  accountType: AccountType = 'buyer',
  language: Language = 'en'
): Promise<StoredUser> {
  const email = profile.email.trim().toLowerCase();
  const existing = await deps.repos.users.findByEmail(email);
  if (existing) {
    const verified = await deps.repos.users.verifyViaGoogle(existing.id);
    if (!verified) throw new ApiError('That account no longer exists.', 404);
    return verified;
  }

  return deps.repos.users.create({
    name: profile.name.trim() || email.split('@')[0] || 'There',
    email,
    passwordHash: null,
    accountType,
    avatarUrl: profile.avatarUrl,
    verificationStatus: defaultVerificationStatus(accountType),
    emailVerified: true,
    language,
    tokenVersion: 0,
    pushTokens: [],
  });
}
