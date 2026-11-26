import { ENV } from '../../config/env';
import { storage } from '../../lib/storage';
import { requireToken } from './currentSession';
import { request } from './http';

/**
 * What a device wants to hear about: its owner's orders (every role), and
 * food posted nearby (buyers: sales only; NGOs: donations and/or sales).
 */
export type AlertSettings = { radiusKm: number; donations: boolean; sales: boolean; vegOnly: boolean; orders: boolean };

export type AlertsState =
  /** This browser cannot get push; on an iPhone it can once added to the Home Screen. */
  | { status: 'unsupported'; needsHomeScreen: boolean }
  /** The person said no to notifications for this site. */
  | { status: 'blocked' }
  | { status: 'off' }
  | { status: 'on'; settings: AlertSettings };

export type AlertsApi = {
  state(): Promise<AlertsState>;
  /** Asks for permission (from a tap), subscribes this device, saves the settings. */
  turnOn(settings: AlertSettings, where: { lat: number; lng: number }, language: 'en' | 'hi'): Promise<'on' | 'blocked'>;
  turnOff(): Promise<void>;
  /** A test alert. On the live app the server sends it; in test mode it is shown here. */
  test(local: { title: string; body: string }): Promise<void>;
};

/** The server's key arrives as base64url; the browser wants the bytes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** Was this subscription made with the server's current key? (A browser that doesn't say: assume yes.) */
export function sameKey(existing: ArrayBuffer | null | undefined, wanted: Uint8Array): boolean {
  if (!existing) return true;
  const have = new Uint8Array(existing);
  return have.length === wanted.length && have.every((byte, i) => byte === wanted[i]);
}

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** iPhone and iPad get Web Push only in the app added to the Home Screen (iOS 16.4+). */
export function needsHomeScreen(): boolean {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

/** This device's subscription, if any. Never waits: `serviceWorker.ready` hangs forever without a worker. */
async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
}

/** The app's service worker: waits for it on a first visit, but not forever. */
async function activeWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('The service worker did not start.')), 10_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function precheck(): Promise<AlertsState | null> {
  if (!pushSupported()) return { status: 'unsupported', needsHomeScreen: needsHomeScreen() };
  if (Notification.permission === 'denied') return { status: 'blocked' };
  return null;
}

type Device = AlertSettings & { endpoint: string };

const realAlerts: AlertsApi = {
  async state() {
    const early = await precheck();
    if (early) return early;
    const subscription = await currentSubscription();
    if (!subscription) return { status: 'off' };
    const token = await requireToken();
    const { items } = await request<{ items: Device[] }>('/v1/push/subscriptions', { method: 'GET', token });
    const mine = items.find((d) => d.endpoint === subscription.endpoint);
    return mine
      ? { status: 'on', settings: { radiusKm: mine.radiusKm, donations: mine.donations, sales: mine.sales, vegOnly: mine.vegOnly, orders: mine.orders !== false } }
      : { status: 'off' };
  },

  async turnOn(settings, where, language) {
    if ((await Notification.requestPermission()) !== 'granted') return 'blocked';
    const { publicKey } = await request<{ publicKey: string }>('/v1/push/key', { method: 'GET' });
    const key = keyBytes(publicKey);
    const registration = await activeWorker();
    let subscription = await registration.pushManager.getSubscription();
    // Made with an older server key (the keys were changed): it would never hear anything.
    if (subscription && !sameKey(subscription.options?.applicationServerKey, key)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const { endpoint, keys } = subscription.toJSON();
    const token = await requireToken();
    await request('/v1/push/subscriptions', { token, body: { endpoint, keys, location: where, ...settings, language } });
    return 'on';
  },

  async turnOff() {
    if (!pushSupported()) return;
    const subscription = await currentSubscription();
    if (!subscription) return;
    try {
      const token = await requireToken();
      await request('/v1/push/subscriptions', { method: 'DELETE', token, body: { endpoint: subscription.endpoint } });
    } finally {
      // Off on this device even if the server could not be told: the push
      // service then answers "gone" and the server forgets it on the next alert.
      await subscription.unsubscribe();
    }
  },

  async test() {
    await request('/v1/push/test', { token: await requireToken() });
  },
};

/** Test mode (previews): no server, so settings stay on this device and the test alert is shown here. */
const DEMO_KEY = 'annapurna.demoAlerts';
const demoAlerts: AlertsApi = {
  async state() {
    const early = await precheck();
    if (early) return early;
    try {
      const saved = JSON.parse(storage.get(DEMO_KEY) ?? 'null') as AlertSettings | null;
      return saved ? { status: 'on', settings: saved } : { status: 'off' };
    } catch {
      return { status: 'off' };
    }
  },
  async turnOn(settings) {
    if ((await Notification.requestPermission()) !== 'granted') return 'blocked';
    storage.set(DEMO_KEY, JSON.stringify(settings));
    return 'on';
  },
  async turnOff() {
    storage.set(DEMO_KEY, 'null');
  },
  async test(local) {
    const registration = await activeWorker();
    await registration.showNotification(local.title, { body: local.body, icon: '/pwa-192.png', tag: 'test', data: { url: '/discover' } });
  },
};

export const alertsApi: AlertsApi = ENV.DEMO_MODE ? demoAlerts : realAlerts;
