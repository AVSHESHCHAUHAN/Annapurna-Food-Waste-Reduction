import { describe, expect, it } from 'vitest';
import { keyBytes, sameKey, inAppBrowser } from './push';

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

describe("an app's built-in browser (never gets push)", () => {
  it('is recognised for WhatsApp, Instagram, Facebook and Android web views, not for Chrome', () => {
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')).toBe(true);
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0')).toBe(true);
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 [FBAN/EMA;FBAV/400.0]')).toBe(true);
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36')).toBe(false);
  });
});
