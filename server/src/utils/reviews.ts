import type { ClaimReview, PublicReview } from '../types/index.js';

/** A review as the public sees it: the reviewer's first name only, never more of them. */
export function publicReview(review: ClaimReview, name: string): PublicReview {
  const out: PublicReview = { stars: review.stars, at: review.at, by: name.trim().split(/\s+/)[0] ?? '' };
  if (review.comment) out.comment = review.comment;
  return out;
}
