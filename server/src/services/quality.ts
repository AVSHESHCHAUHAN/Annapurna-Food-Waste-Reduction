import { z } from 'zod';
import { MAX_COMMENT, MAX_NOTE, PUBLIC_REVIEWS, REFUSAL_REASONS, SAFETY_REASONS } from '../config/quality.js';
import type { Repositories } from '../db/repositories.js';
import type { Claim, PublicReview, Rating, StoredUser } from '../types/index.js';
import { ApiError } from '../utils/errors.js';
import { withdrawListing, type MarketDeps } from './market.js';

/**
 * Food-quality protection, part 1: the person collecting can refuse food at
 * the counter with a reason, and rate a pickup once it is collected.
 *
 * Refusing:
 *  - only the claimant, only a reserved (accepted) pickup: ONE guarded update
 *  - the stock is NOT given back: food someone refused is not offered again
 *  - a safety reason (smells off, looks spoiled, unsafe packing) takes the
 *    whole listing down and cancels every other open pickup on it
 *  - the business is told, with the reason
 */

const refuseBody = z.object({
  reason: z.enum(REFUSAL_REASONS),
  note: z.string().trim().max(MAX_NOTE).optional(),
});

const reviewBody = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(MAX_COMMENT).optional(),
});

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw ApiError.badRequest(issue?.message ?? 'Check the form.', String(issue?.path[0] ?? ''));
  }
  return parsed.data;
}

export async function refuseClaim(deps: MarketDeps, claimant: StoredUser, claimId: string, body: unknown): Promise<Claim> {
  const { reason, note } = parse(refuseBody, body);
  // "Other" needs words: the business has to understand what went wrong.
  if (reason === 'other' && !note) throw ApiError.badRequest('Say what was wrong.', 'note');
  const refused = await deps.repos.claims.transition(
    claimId,
    { from: ['accepted'], claimantId: claimant.id },
    { status: 'refused', refusal: { reason, ...(note ? { note } : {}) }, refusedAt: deps.now().toISOString() }
  );
  if (!refused) throw new ApiError('Only a reserved pickup can be refused.', 409, undefined, 'not_reserved');

  const takenDown = SAFETY_REASONS.includes(reason) ? (await withdrawListing(deps, refused.ownerId, refused.listingId)) !== null : false;
  deps.onOrderEvent?.({ kind: 'refused', claim: refused, takenDown });
  return refused;
}

export async function reviewClaim(deps: MarketDeps, claimant: StoredUser, claimId: string, body: unknown): Promise<Claim> {
  const { stars, comment } = parse(reviewBody, body);
  const reviewed = await deps.repos.claims.review(claimId, claimant.id, { stars, ...(comment ? { comment } : {}), at: deps.now().toISOString() });
  if (!reviewed) throw new ApiError('Only a collected pickup can be rated, once.', 409, undefined, 'cannot_review');
  return reviewed;
}

/** What anyone may see about a business's standing. */
export async function businessStanding(repos: Repositories, ownerId: string): Promise<{ rating: Rating; reviews: PublicReview[] }> {
  const [rating, reviews] = await Promise.all([repos.claims.ratingFor(ownerId), repos.claims.recentReviews(ownerId, PUBLIC_REVIEWS)]);
  return { rating, reviews };
}
