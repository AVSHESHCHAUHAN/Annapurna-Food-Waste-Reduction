/**
 * Food-quality rules, mirrored from `server/src/config/quality.ts`
 * (`tests/quality-lists.test.ts` fails if they differ). The server decides.
 */
export const REFUSAL_REASONS = ['too_salty', 'too_spicy', 'smells_off', 'looks_spoiled', 'not_as_described', 'unsafe_packing', 'other'] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];

/** These take the whole listing down (nobody else is handed it). */
export const SAFETY_REASONS: readonly RefusalReason[] = ['smells_off', 'looks_spoiled', 'unsafe_packing'];

export const MAX_NOTE = 300;
export const MAX_COMMENT = 300;

export type Rating = { average: number; count: number };
export type PublicReview = { stars: number; comment?: string; at: string; by: string };
