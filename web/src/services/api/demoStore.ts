/**
 * Test mode only: keeps the made-up data of this browser tab across a
 * reload, so a demo survives someone pressing refresh. sessionStorage is
 * per tab and never leaves the phone. Blocked or full storage just means
 * the data lasts until the tab is closed or reloaded, as before.
 */
export const demoStore = {
  load<T>(key: string): T | null {
    try {
      const raw = globalThis.sessionStorage?.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  save(key: string, value: unknown): void {
    try {
      globalThis.sessionStorage?.setItem(key, JSON.stringify(value));
    } catch {
      // Full or blocked: kept in memory only.
    }
  },
};
