import bcrypt from 'bcryptjs';
import type { Repositories } from '../db/repositories.js';
import { ERASED_NAME, type StoredUser } from '../types/index.js';
import { ApiError } from '../utils/errors.js';
import { NO_ACCOUNT_HASH } from './auth.js';
import type { DocumentStore } from './documents/index.js';
import { withdrawListing } from './market.js';

export type DeletionDeps = { repos: Repositories; documents: DocumentStore; now: () => Date };

/**
 * "Delete my account" (Google Play and India's DPDP Act both expect it).
 * Needs the password again. Then, in an order where every step is safe to
 * repeat if a later one fails:
 *  1. their listings are withdrawn, which cancels open reservations on them;
 *  2. their own open reservations are cancelled and the servings given back
 *     (each by winning the claim's guarded change first, as everywhere);
 *  3. their name and phone leave every order, either side;
 *  4. food alerts off, every session ended, the verification document deleted;
 *  5. the account record is erased: nothing personal left, it can never sign
 *     in, and its address is free to sign up again as a new account.
 * Orders stay (the other side keeps their history), with "Deleted account".
 */
export async function deleteAccount(deps: DeletionDeps, user: StoredUser, password: string): Promise<void> {
  const ok = await bcrypt.compare(password, user.passwordHash ?? NO_ACCOUNT_HASH);
  if (!user.passwordHash || !ok) throw new ApiError('That password is not right.', 401, 'password', 'wrong_password');
  const nowIso = deps.now().toISOString();

  for (const listing of await deps.repos.listings.listByOwner(user.id)) await withdrawListing(deps, user.id, listing.id);
  for (const claim of await deps.repos.claims.listFor(user.id)) {
    if (claim.claimantId !== user.id || (claim.status !== 'pending' && claim.status !== 'accepted')) continue;
    const won = await deps.repos.claims.transition(claim.id, { from: ['pending', 'accepted'], claimantId: user.id }, { status: 'cancelled' });
    if (won) await deps.repos.listings.release(won.listingId, won.quantity);
  }
  await deps.repos.claims.forgetParty(user.id, ERASED_NAME);
  await deps.repos.push.removeForUser(user.id);
  await deps.repos.businesses.remove(user.id);
  await deps.repos.sessions.revokeAllForUser(user.id, nowIso);
  if (user.verificationDocKey) await deps.documents.delete(user.verificationDocKey);
  await deps.repos.users.erase(user.id, nowIso);
}
