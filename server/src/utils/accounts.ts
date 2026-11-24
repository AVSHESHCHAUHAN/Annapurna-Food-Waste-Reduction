import type { AccountType, StoredUser, User, VerificationStatus } from '../types/index.js';

/**
 * Where a new account starts. A buyer has nothing to verify; a business
 * or NGO must be checked before it can list or be trusted with pickups.
 *
 * Also the fallback for a stored record that predates the field, so an old
 * business account reads as unverified rather than as missing a status.
 */
export function defaultVerificationStatus(accountType: AccountType): VerificationStatus {
  return accountType === 'buyer' ? 'verified' : 'unverified';
}

/** The account as it may leave the server: no password hash, push tokens or
 *  token version, under any key. */
export function publicUser(stored: StoredUser): User {
  // The document's storage key stays on the server: admins fetch the file
  // through an admin-only route, the applicant only needs to know it is there.
  const { passwordHash, pushTokens, tokenVersion, verificationDocKey, ...user } = stored;
  void passwordHash;
  void pushTokens;
  void tokenVersion;
  void verificationDocKey;
  return user;
}
