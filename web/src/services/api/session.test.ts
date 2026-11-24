import { describe, expect, it, vi } from 'vitest';
import { createSessionStore } from './session';
import { AuthError, type AuthSession } from './types';

const session = (token: string, expiresInMs: number, now = 1_000_000): AuthSession => ({
  token,
  tokenExpiresAt: new Date(now + expiresInMs).toISOString(),
  user: { id: 'u1', name: 'Meena', email: 'm@e.co', accountType: 'buyer', verificationStatus: 'unverified', emailVerified: true, language: 'en', createdAt: '' },
});

describe('session store', () => {
  it('two refreshes at the same moment spend the cookie once', async () => {
    const refresh = vi.fn(async () => session('t1', 900_000));
    const store = createSessionStore({ refresh }, () => 1_000_000);
    const [a, b] = await Promise.all([store.restore(), store.restore()]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(a?.token).toBe('t1');
    expect(b?.token).toBe('t1');
  });

  it('no cookie means signed out, not an error', async () => {
    const store = createSessionStore({ refresh: async () => Promise.reject(new AuthError('signedOut')) });
    await expect(store.restore()).resolves.toBeNull();
    expect(store.session).toBeNull();
  });

  it('a network failure is reported, not mistaken for "signed out"', async () => {
    const store = createSessionStore({ refresh: async () => Promise.reject(new AuthError('network')) });
    await expect(store.restore()).rejects.toMatchObject({ code: 'network' });
  });

  it('reuses a token with time left, refreshes one about to expire', async () => {
    let now = 1_000_000;
    const refresh = vi.fn(async () => session('fresh', 900_000, now));
    const store = createSessionStore({ refresh }, () => now);
    store.set(session('current', 120_000, now));
    expect(await store.token()).toBe('current');
    now += 90_000; // 30 s left: too close
    expect(await store.token()).toBe('fresh');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps tokens out of browser storage', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem, getItem: () => null });
    vi.stubGlobal('sessionStorage', { setItem, getItem: () => null });
    const store = createSessionStore({ refresh: async () => session('t', 900_000) });
    await store.restore();
    store.set(session('t2', 900_000));
    expect(setItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
