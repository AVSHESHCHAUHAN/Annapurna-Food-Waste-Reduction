import { env } from '../config/env.js';
import { ApiError } from '../utils/errors.js';

/**
 * Verifies a Google ID token.
 *
 * The app obtains the token from Google and sends it here; this asks Google
 * whether it is genuine and who it belongs to. The app cannot be trusted to
 * do that itself — anyone can POST an email address to `/auth/google`, so
 * without this check "sign in with Google" would mean "sign in as anybody".
 *
 * `aud` is checked against our own client IDs for the same reason: a valid
 * Google token issued to a completely different app is still a valid Google
 * token, and accepting one would let that app's developer log in as any of
 * our users who share an email with theirs.
 */

const TOKEN_INFO = 'https://oauth2.googleapis.com/tokeninfo';

export type GoogleProfile = {
  email: string;
  name: string;
  avatarUrl?: string;
};

type TokenInfo = {
  aud?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  exp?: string;
};

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  if (env.googleClientIds.length === 0) {
    throw new ApiError(
      'Google sign-in is not configured on this server yet.',
      503
    );
  }

  let info: TokenInfo;
  try {
    const response = await fetch(`${TOKEN_INFO}?id_token=${encodeURIComponent(idToken)}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw ApiError.unauthorized('That Google sign-in could not be verified.');
    info = (await response.json()) as TokenInfo;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('Could not reach Google to check that sign-in. Please try again.', 503);
  }

  if (!info.aud || !env.googleClientIds.includes(info.aud)) {
    throw ApiError.unauthorized('That Google sign-in was issued for a different app.');
  }

  // tokeninfo reports these as strings, so a plain truthiness check on
  // email_verified would accept the string "false".
  const verified = info.email_verified === true || info.email_verified === 'true';
  if (!info.email || !verified) {
    throw ApiError.unauthorized('That Google account has no verified email address.');
  }

  if (info.exp && Number(info.exp) * 1000 < Date.now()) {
    throw ApiError.unauthorized('That Google sign-in has expired. Please try again.');
  }

  return {
    email: info.email,
    name: info.name ?? info.email.split('@')[0] ?? 'There',
    avatarUrl: info.picture,
  };
}
