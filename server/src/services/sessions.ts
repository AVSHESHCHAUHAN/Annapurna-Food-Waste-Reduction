import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { Repositories } from '../db/repositories.js';
import type { AuthSession, StoredUser } from '../types/index.js';
import { publicUser } from '../utils/accounts.js';
import { ApiError } from '../utils/errors.js';

/**
 * Sessions: a short access token plus a long refresh token per device.
 *
 *  - Access token: a 15-minute JWT sent as `Authorization: Bearer`. It
 *    carries the account's `tokenVersion`; "log out everywhere" and a
 *    password reset bump that, which kills every access token at once.
 *  - Refresh token: 32 random bytes in an httpOnly, SameSite=Strict cookie
 *    scoped to /v1/auth. Page scripts cannot read it, other sites cannot send
 *    it. Only its SHA-256 is stored.
 *  - Rotation: each refresh swaps the token for a new one (compare-and-swap
 *    in the repository). Presenting an old token later than a short grace
 *    window means it was copied: that session is revoked.
 */
export const ACCESS_TOKEN_MINUTES = 15;
export const REFRESH_DAYS = 30;
/** Two tabs refreshing at once both present the same token; the slower one
 *  must not be treated as theft. */
export const REUSE_GRACE_SECONDS = 30;

export const REFRESH_COOKIE = 'ap_rt';
const REFRESH_COOKIE_PATH = '/v1/auth';

export type SessionDeps = { repos: Repositories; now: () => Date };

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const newRefreshToken = () => randomBytes(32).toString('base64url');

function issueAccessToken(user: StoredUser, sessionId: string, now: Date): { token: string; expiresAt: string } {
  const iat = Math.floor(now.getTime() / 1000);
  const ttl = ACCESS_TOKEN_MINUTES * 60;
  const token = jwt.sign({ sub: user.id, sid: sessionId, ver: user.tokenVersion, iat }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: ttl,
  });
  return { token, expiresAt: new Date((iat + ttl) * 1000).toISOString() };
}

export type AccessClaims = { userId: string; sessionId: string; version: number };

export function verifyAccessToken(token: string, now: Date): AccessClaims {
  try {
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      clockTimestamp: Math.floor(now.getTime() / 1000),
    });
    if (typeof payload === 'string') throw new Error('string payload');
    const { sub, sid, ver } = payload as { sub?: unknown; sid?: unknown; ver?: unknown };
    if (typeof sub !== 'string' || typeof sid !== 'string' || typeof ver !== 'number') throw new Error('claims');
    return { userId: sub, sessionId: sid, version: ver };
  } catch {
    throw ApiError.unauthorized();
  }
}

function sessionBody(user: StoredUser, sessionId: string, now: Date): AuthSession {
  const access = issueAccessToken(user, sessionId, now);
  return { token: access.token, tokenExpiresAt: access.expiresAt, user: publicUser(user) };
}

const refreshExpiry = (now: Date) => new Date(now.getTime() + REFRESH_DAYS * 86_400_000).toISOString();

/** Signs a verified account in on one device. */
export async function startSession(
  deps: SessionDeps,
  user: StoredUser,
  userAgent?: string
): Promise<{ body: AuthSession; refreshToken: string }> {
  const now = deps.now();
  const refreshToken = newRefreshToken();
  const session = await deps.repos.sessions.create({
    userId: user.id,
    refreshHash: sha256(refreshToken),
    expiresAt: refreshExpiry(now),
    userAgent: userAgent?.slice(0, 200),
    nowIso: now.toISOString(),
  });
  return { body: sessionBody(user, session.id, now), refreshToken };
}

/** Swaps a refresh token for a new one and a fresh access token. */
export async function refreshSession(
  deps: SessionDeps,
  refreshToken: string
): Promise<{ body: AuthSession; refreshToken: string }> {
  const now = deps.now();
  const nowIso = now.toISOString();
  const presented = sha256(refreshToken);
  const next = newRefreshToken();

  const session = await deps.repos.sessions.rotate(presented, sha256(next), nowIso, refreshExpiry(now));
  if (!session) {
    const replayed = await deps.repos.sessions.findByPreviousHash(presented);
    if (replayed && !replayed.revokedAt) {
      const sinceRotation = now.getTime() - new Date(replayed.lastUsedAt).getTime();
      if (sinceRotation > REUSE_GRACE_SECONDS * 1000) {
        await deps.repos.sessions.revoke(replayed.userId, replayed.id, nowIso);
      }
    }
    throw ApiError.unauthorized();
  }

  const user = await deps.repos.users.findById(session.userId);
  if (!user || !user.emailVerified) {
    await deps.repos.sessions.revoke(session.userId, session.id, nowIso);
    throw ApiError.unauthorized();
  }
  return { body: sessionBody(user, session.id, now), refreshToken: next };
}

/** Logout on this device. Unknown or already revoked tokens are fine. */
export async function endSession(deps: SessionDeps, refreshToken: string): Promise<void> {
  await deps.repos.sessions.revokeByHash(sha256(refreshToken), deps.now().toISOString());
}

/** Logout everywhere: every access token, every refresh token, and every device's food alerts. */
export async function endAllSessions(deps: SessionDeps, userId: string): Promise<void> {
  await deps.repos.users.bumpTokenVersion(userId);
  await deps.repos.sessions.revokeAllForUser(userId, deps.now().toISOString());
  await deps.repos.push.removeForUser(userId);
}

function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    // Browsers drop Secure cookies on plain http, which local development
    // and the tests use; production is https only.
    secure: env.isProduction,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions(), maxAge: REFRESH_DAYS * 86_400_000 });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
}

/** Express does not parse cookies by itself; this reads just ours. */
export function readRefreshCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== REFRESH_COOKIE) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      const value = decodeURIComponent(raw);
      return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
    } catch {
      return null;
    }
  }
  return null;
}
