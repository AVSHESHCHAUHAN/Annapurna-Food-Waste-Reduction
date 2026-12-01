/**
 * Food-quality protection: refusing food at pickup, and ratings. ONE place;
 * the app mirrors the lists (`web/src/lib/quality.ts`, checked by
 * `tests/quality-lists.test.ts` in the web app).
 */

/** Why food was refused at the counter. */
export const REFUSAL_REASONS = ['too_salty', 'too_spicy', 'smells_off', 'looks_spoiled', 'not_as_described', 'unsafe_packing', 'other'] as const;
export type RefusalReason = (typeof REFUSAL_REASONS)[number];

/**
 * Reasons that mean nobody should be handed this food: the listing is taken
 * down at once and every other open reservation on it is cancelled.
 * Taste (salt, spice) and "not as described" only end this one pickup.
 */
export const SAFETY_REASONS: readonly RefusalReason[] = ['smells_off', 'looks_spoiled', 'unsafe_packing'];

export const MAX_NOTE = 300;
export const MAX_COMMENT = 300;

/** Reviews shown on a business's public page. */
export const PUBLIC_REVIEWS = 5;
