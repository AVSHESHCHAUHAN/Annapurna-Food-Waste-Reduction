import { ENV } from '../../config/env';
import { AuthError } from './types';

type Body = { message?: string; code?: string; field?: string };

/** Maps a failed response to something a screen can translate. */
export function toAuthError(status: number, body: Body): AuthError {
  const error = baseError(status, body);
  return body.code ? new AuthError(error.code, error.field, body.code) : error;
}

function baseError(status: number, body: Body): AuthError {
  if (status === 429) return new AuthError('tooMany');
  if (body.code === 'email_unverified') return new AuthError('emailUnverified');
  if (body.code === 'code_invalid') return new AuthError('codeInvalid', 'code');
  if (status === 401) return new AuthError(body.field === 'password' ? 'wrongPassword' : 'signedOut');
  // 403 without a known code means our setup is wrong (e.g. an origin the
  // server does not know): not something the person can fix.
  if (status >= 400 && status < 500 && (status !== 403 || body.code)) return new AuthError('invalid', body.field);
  return new AuthError('server');
}

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; token?: string };

/** A file from our server (admin document download). */
export async function requestFile(path: string, token: string): Promise<Blob> {
  let res: Response;
  try {
    res = await fetch(`${ENV.API_URL}${path}`, { credentials: 'include', headers: { authorization: `Bearer ${token}` } });
  } catch {
    throw new AuthError('network');
  }
  if (res.ok) return res.blob();
  let data: Body = {};
  try {
    data = (await res.json()) as Body;
  } catch {
    data = {};
  }
  throw toAuthError(res.status, data);
}

/** One request to our server. Screens never call this: they use services/api/*. */
export async function request<T>(path: string, { method = 'POST', body, token }: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${ENV.API_URL}${path}`, {
      method,
      // The refresh cookie belongs to the server's address. "include" lets
      // the browser send it there; it is httpOnly, so no script can read it.
      credentials: 'include',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AuthError('network');
  }

  let data: unknown = undefined;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      data = undefined;
    }
  }
  if (res.ok) return data as T;
  throw toAuthError(res.status, (data ?? {}) as Body);
}
