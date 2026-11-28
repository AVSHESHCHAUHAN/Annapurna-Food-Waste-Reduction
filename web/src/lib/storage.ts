/**
 * Per-device preferences (theme, language). Never used for anything that
 * must survive or be shared: that belongs on the server.
 *
 * Browser storage can be missing or throw (private mode, blocked site data,
 * some in-app browsers). Values are therefore also kept in memory for the
 * session, and memory is read first. Without that, a blocked storage would
 * make the first-visit language screen come back after every tap.
 */
const memory = new Map<string, string>();

function local(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export const storage = {
  get(key: string): string | null {
    const remembered = memory.get(key);
    if (remembered !== undefined) return remembered;
    try {
      return local()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },

  set(key: string, value: string): void {
    memory.set(key, value);
    try {
      local()?.setItem(key, value);
    } catch {
      // Not remembered after this session. Nothing else to do.
    }
  },

  /** Tests only. */
  clearMemory(): void {
    memory.clear();
  },
};

export const STORAGE_KEYS = {
  /** Before palettes: one of six theme names. Read once to carry the choice over. */
  theme: 'annapurna.theme',
  palette: 'annapurna.palette',
  mode: 'annapurna.mode',
  language: 'annapurna.language',
  /** '1' after signing in on this device. Not a token: it only saves anonymous
   *  visitors a needless "am I signed in?" request on every visit. */
  hasSession: 'annapurna.hasSession',
  /** Pickups already thanked for (ids), so the thank-you shows once. */
  thanked: 'annapurna.thanked',
} as const;
