import type { AccountType, VerificationStatus } from '../types/index.js';

/**
 * Where a new account starts. A household has nothing to verify; a business
 * or NGO must be checked before it can list or be trusted with pickups.
 *
 * Also the fallback for a stored record that predates the field, so an old
 * business account reads as unverified rather than as missing a status.
 */
export function defaultVerificationStatus(accountType: AccountType): VerificationStatus {
  return accountType === 'consumer' ? 'verified' : 'unverified';
}
