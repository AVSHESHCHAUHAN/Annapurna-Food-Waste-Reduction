import { describe, expect, it } from 'vitest';
import { keyBytes, sameKey } from './push';

describe('push key', () => {
  it('turns the server\'s base64url key into the 65 bytes a browser subscribes with', () => {
    // A P-256 public key: 0x04 then 64 bytes, as `web-push generate-vapid-keys` prints it.
    const bytes = new Uint8Array(65).map((_, i) => (i === 0 ? 4 : i));
    const base64url = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(base64url).toHaveLength(87);
    expect([...keyBytes(base64url)]).toEqual([...bytes]);
  });

  it('spots a subscription made with an older server key, so turning on subscribes again', () => {
    const key = new Uint8Array(65).map((_, i) => i);
    const other = key.map((b, i) => (i === 64 ? b + 1 : b));
    expect(sameKey(key.slice().buffer, key)).toBe(true);
    expect(sameKey(other.buffer, key)).toBe(false);
    expect(sameKey(key.slice(0, 64).buffer, key)).toBe(false);
    // A browser that does not say which key it used: keep its subscription.
    expect(sameKey(null, key)).toBe(true);
    expect(sameKey(undefined, key)).toBe(true);
  });
});
