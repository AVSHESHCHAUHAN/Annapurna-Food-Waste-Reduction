import { afterEach, describe, expect, it, vi } from 'vitest';
import { storage } from './storage';

afterEach(() => {
  vi.unstubAllGlobals();
  storage.clearMemory();
});

describe('storage', () => {
  it('returns null and does not throw when there is no localStorage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(storage.get('k')).toBeNull();
    expect(() => storage.set('k', 'v')).not.toThrow();
  });

  it('keeps a value for the session when localStorage throws on every call', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    expect(storage.get('k')).toBeNull();
    storage.set('k', 'v');
    expect(storage.get('k')).toBe('v');
  });

  it('keeps a value when reads work but writes throw (quota 0)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });
    storage.set('k', 'v');
    expect(storage.get('k')).toBe('v');
  });

  it('reads a value saved in an earlier session', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'k' ? 'saved' : null), setItem: () => {} });
    expect(storage.get('k')).toBe('saved');
  });
});
