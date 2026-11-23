import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import type { CodePurpose, Repositories } from '../db/repositories.js';
import type { StoredUser } from '../types/index.js';
import { composeEmail, type Mailer } from './email/index.js';

/**
 * One-time codes: 6 digits, emailed, valid 10 minutes, 5 tries.
 *
 * Only an HMAC of the code is stored, keyed with a secret the database does
 * not hold — a leaked `codes` collection cannot be brute-forced offline the
 * way a plain hash of a 6-digit number could (a million guesses).
 */
export const CODE_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
/** A new code is not sent again within this many seconds of the last one. */
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_CODES_PER_HOUR = 5;

export type CodeDeps = { repos: Repositories; mailer: Mailer; now: () => Date };

const key = createHash('sha256').update(`annapurna-codes:${env.jwtSecret}`).digest();

export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashCode(userId: string, purpose: CodePurpose, code: string): string {
  return createHmac('sha256', key).update(`${purpose}:${userId}:${code}`).digest('hex');
}

/**
 * Sends a fresh code unless one went out in the last minute or five in the
 * last hour. Limited sends are skipped silently: the routes answer the same
 * way either way, so the answer never tells anyone whether an account exists.
 */
export async function sendCode(deps: CodeDeps, user: StoredUser, purpose: CodePurpose): Promise<'sent' | 'limited'> {
  const now = deps.now();
  const since = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();

  if ((await deps.repos.codes.countIssuedSince(user.id, purpose, since(RESEND_COOLDOWN_SECONDS))) > 0) return 'limited';
  if ((await deps.repos.codes.countIssuedSince(user.id, purpose, since(3600))) >= MAX_CODES_PER_HOUR) return 'limited';

  const code = newCode();
  await deps.repos.codes.issue({
    userId: user.id,
    purpose,
    codeHash: hashCode(user.id, purpose, code),
    expiresAt: new Date(now.getTime() + CODE_TTL_MINUTES * 60_000).toISOString(),
    nowIso: now.toISOString(),
  });
  await deps.mailer.send(composeEmail(purpose, user.email, user.language, code));
  return 'sent';
}

/**
 * True only if `code` is this user's live code for `purpose`, and this call
 * used it up. The attempt is counted before comparing (see
 * CodeRepository.recordAttempt), so the 6th guess fails even if it is right.
 */
export async function checkCode(deps: CodeDeps, userId: string, purpose: CodePurpose, code: string): Promise<boolean> {
  const nowIso = deps.now().toISOString();
  const live = await deps.repos.codes.recordAttempt(userId, purpose, nowIso, MAX_ATTEMPTS);
  if (!live) return false;

  const expected = Buffer.from(live.codeHash, 'hex');
  const actual = Buffer.from(hashCode(userId, purpose, code), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return false;

  return deps.repos.codes.consume(userId, live.id, nowIso);
}
