import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODES, PALETTES, parsePreference, resolveTheme, THEMES } from '../src/theme/theme';

// Reads the real stylesheet, so a colour changed there is checked here.
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

function tokens(theme: string): Record<string, string> {
  const selector = theme === 'saffron-light' ? /:root,\s*\[data-theme="saffron-light"\]\s*\{([^}]*)\}/ : new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`);
  const block = css.match(selector)?.[1];
  if (!block) throw new Error(`no token block for theme "${theme}"`);
  return Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1] as string, (m[2] as string).toLowerCase()]));
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r as number) + 0.7152 * (g as number) + 0.0722 * (b as number);
};
const ratio = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

// [foreground, background, minimum]: every pairing the screens use.
// Text needs 4.5:1; borders, icons and food marks 3:1 (WCAG 1.4.3 / 1.4.11).
const PAIRS: [string, string, number][] = [
  ['text', 'bg', 4.5],
  ['text', 'card', 4.5],
  ['text', 'muted', 4.5],
  ['text-2', 'bg', 4.5],
  ['text-2', 'card', 4.5],
  ['text-2', 'muted', 4.5],
  ['on-primary', 'primary', 4.5],
  ['primary-ink', 'primary-soft', 4.5],
  ['primary-ink', 'bg', 4.5],
  ['primary-ink', 'card', 4.5],
  ['on-hero', 'hero', 4.5],
  ['on-hero-muted', 'hero', 4.5],
  ['hero-accent', 'hero', 4.5],
  ['hero', 'on-hero', 4.5], // the light button on the hero band
  // Text on the premium blend, at every stop of the gradient.
  ...(['blend-from', 'blend-via', 'blend-to'] as const).flatMap((stop) => [
    ['on-hero', stop, 4.5] as [string, string, number],
    ['on-hero-muted', stop, 4.5] as [string, string, number],
    ['hero-accent', stop, 4.5] as [string, string, number],
  ]),
  ['donate', 'donate-soft', 4.5],
  ['donate', 'card', 4.5],
  ['sale', 'sale-soft', 4.5],
  ['sale', 'card', 4.5],
  ['warn', 'warn-soft', 4.5],
  ['warn', 'card', 4.5],
  ['urgent', 'urgent-soft', 4.5],
  ['danger', 'card', 4.5],
  ['danger', 'bg', 4.5],
  ['on-saffron', 'saffron', 4.5],
  ['saffron', 'card', 3],
  ['primary', 'card', 3],
  ['primary', 'bg', 3],
  ['border-strong', 'card', 3],
  ['border-strong', 'bg', 3],
  ['veg', 'card', 3],
  ['nonveg', 'card', 3],
  ['qr-ink', 'qr-bg', 7],
];

describe('every theme is readable', () => {
  for (const theme of THEMES) {
    it(`${theme}: every text and border pair meets WCAG contrast`, () => {
      const t = tokens(theme);
      const failures = PAIRS.flatMap(([fg, bg, min]) => {
        const [f, b] = [t[fg], t[bg]];
        if (!f || !b) return [`missing --${!f ? fg : bg}`];
        const r = ratio(f, b);
        return r < min ? [`${fg} on ${bg}: ${r.toFixed(2)}:1 (needs ${min})`] : [];
      });
      expect(failures).toEqual([]);
    });
  }

  it('the themes define the same tokens (none forgotten)', () => {
    const names = (theme: string) => Object.keys(tokens(theme)).sort();
    for (const theme of THEMES) expect(names(theme)).toEqual(names('saffron-light'));
  });
});

// index.html sets the theme before the app loads (no white flash). It must
// pick exactly what the app picks, for every saved value.
describe('the theme set before first paint matches the app', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';

  type Saved = { palette: string | null; mode: string | null; theme: string | null };
  function firstPaint(saved: Saved, phoneDark: boolean): string {
    const root = { dataset: {} as Record<string, string> };
    const window = {
      localStorage: { getItem: (key: string) => saved[key.replace('annapurna.', '') as keyof Saved] ?? null },
      matchMedia: () => ({ matches: phoneDark }),
    };
    new Function('window', 'document', script)(window, { documentElement: root });
    return root.dataset.theme ?? '';
  }

  const palettes = [null, 'nonsense', ...PALETTES];
  const modes = [null, 'nonsense', ...MODES];
  const legacy = [null, 'nonsense', 'constructor', 'light', 'dark', 'ocean', 'saffron', 'royal', 'midnight'];
  for (const palette of palettes) {
    for (const mode of modes) {
      for (const theme of legacy) {
        for (const phoneDark of [false, true]) {
          const saved = { palette, mode, theme };
          it(`saved ${JSON.stringify(saved)}, phone ${phoneDark ? 'dark' : 'light'}`, () => {
            expect(firstPaint(saved, phoneDark)).toBe(resolveTheme(parsePreference(palette, mode, theme), phoneDark));
          });
        }
      }
    }
  }
});
