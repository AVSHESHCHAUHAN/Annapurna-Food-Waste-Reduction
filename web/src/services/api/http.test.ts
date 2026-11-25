import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENV } from '../../config/env';
import { request, toAuthError } from './http';
import { AuthError } from './types';

afterEach(() => vi.unstubAllGlobals());

describe('server errors become translatable codes', () => {
  it.each([
    [429, {}, 'tooMany'],
    [403, { code: 'email_unverified' }, 'emailUnverified'],
    [400, { code: 'code_invalid', field: 'code' }, 'codeInvalid'],
    [401, { field: 'password' }, 'wrongPassword'],
    [401, {}, 'signedOut'],
    [400, { field: 'email' }, 'invalid'],
    [403, {}, 'server'],
    [500, {}, 'server'],
  ] as const)('%i %j -> %s', (status, body, code) => {
    expect(toAuthError(status, body).code).toBe(code);
  });

  it("keeps the server's own code, so a screen can say more", () => {
    const err = toAuthError(400, { code: 'fssai_invalid', field: 'fssaiNumber' });
    expect(err.code).toBe('invalid');
    expect(err.serverCode).toBe('fssai_invalid');
    expect(toAuthError(403, { code: 'not_admin' }).serverCode).toBe('not_admin');
  });

  it('keeps the field the server pointed at', () => {
    expect(toAuthError(400, { field: 'businessName' }).field).toBe('businessName');
  });
});

describe('request', () => {
  it('sends JSON with the cookie allowed, and the token only when given', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ sent: true }), { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    await request('/v1/auth/register', { body: { email: 'a@b.co' } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ENV.API_URL}/v1/auth/register`);
    expect(init.credentials).toBe('include');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"email":"a@b.co"}');
    expect(init.headers).toEqual({ 'content-type': 'application/json' });

    await request('/v1/auth/logout-all', { token: 'abc' });
    const [, second] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(second.headers).toEqual({ authorization: 'Bearer abc' });
  });

  it('no connection is "network", not a crash', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(request('/v1/auth/login', { body: {} })).rejects.toMatchObject({ code: 'network' });
  });

  it('an error page that is not JSON is still a clean error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })));
    const err = await request('/v1/auth/login', { body: {} }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AuthError);
    expect((err as AuthError).code).toBe('server');
  });

  it('204 resolves with nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    await expect(request('/v1/auth/logout')).resolves.toBeUndefined();
  });
});
