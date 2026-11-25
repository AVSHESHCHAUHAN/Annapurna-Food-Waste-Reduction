import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FILM_EMBED_ORIGIN, FILM_EMBED_URL } from '../src/lib/film';

const configPath = fileURLToPath(new URL('../public/staticwebapp.config.json', import.meta.url));
const indexPath = fileURLToPath(new URL('../index.html', import.meta.url));

type HostingConfig = {
  navigationFallback: { rewrite: string; exclude: string[] };
  globalHeaders: Record<string, string>;
};
const config = JSON.parse(readFileSync(configPath, 'utf8')) as HostingConfig;

function directive(csp: string, name: string): string[] {
  const part = csp.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${name} `));
  return part ? part.split(/\s+/).slice(1) : [];
}

describe('hosting config (Azure Static Web Apps)', () => {
  const csp = config.globalHeaders['content-security-policy'] ?? '';

  // The inline theme script in index.html is the only inline script. If it
  // changes and the hash here does not, the browser blocks it and dark mode
  // flashes white on every load. Vite copies it byte for byte (checked).
  it('allows exactly the inline script in index.html', () => {
    const html = readFileSync(indexPath, 'utf8');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '');
    expect(inline).toHaveLength(1);
    const hash = createHash('sha256').update(inline[0] ?? '').digest('base64');
    expect(directive(csp, 'script-src')).toContain(`'sha256-${hash}'`);
  });

  it('never allows unsafe script sources', () => {
    const scripts = directive(csp, 'script-src');
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
    // The app talks to our server and nothing else.
    expect(directive(csp, 'connect-src')).toEqual(["'self'", 'https://api.annapurna.my.id']);
    // Food photos are served by our server.
    expect(directive(csp, 'img-src')).toContain('https://api.annapurna.my.id');
    expect(directive(csp, 'frame-ancestors')).toEqual(["'none'"]);
  });

  // The home page plays FSSAI's film in YouTube's privacy-enhanced player,
  // and frames nothing else. Without this, the player is blocked.
  it('frames only the film player', () => {
    expect(directive(csp, 'frame-src')).toEqual([FILM_EMBED_ORIGIN]);
    expect(FILM_EMBED_URL.startsWith(`${FILM_EMBED_ORIGIN}/embed/`)).toBe(true);
  });

  it('serves the app for in-app addresses but not for missing files', () => {
    expect(config.navigationFallback.rewrite).toBe('/index.html');
    expect(config.navigationFallback.exclude).toContain('/assets/*');
  });

  it('makes the browser check for a new version on every visit', () => {
    // index.html and sw.js must not be cached, or updates never arrive.
    expect(config.globalHeaders['cache-control']).toBe('no-cache');
  });

  it('stays under the 20 KB limit Azure documents for this file', () => {
    expect(statSync(configPath).size).toBeLessThan(20 * 1024);
  });
});
