import webpush from 'web-push';
import { can, type Action } from '../../config/permissions.js';
import type { Repositories } from '../../db/repositories.js';
import type { Listing } from '../../types/index.js';
import type { OrderEvent } from '../market.js';
import { nearbyMessage, orderMessage, type PushMessage } from './messages.js';

export { vapidPairMatches } from './vapid.js';
export { nearbyMessage, orderMessage, testMessage, PUSH_TEXT, type PushLanguage, type PushMessage } from './messages.js';

/** Alerts reach at most this far, the largest radius anyone can choose. */
export const PUSH_MAX_KM = 14;
/** At most one alert per device in this many minutes, however much is posted. */
export const PUSH_GAP_MINUTES = 10;
/** Devices sent to at once; the rest wait their turn. */
const PUSH_PARALLEL = 10;

/**
 * The servers browsers use for Web Push. The server sends a request to the
 * endpoint a browser gives it, so any other address is refused: otherwise a
 * caller could make our server POST to a URL of their choosing (SSRF).
 */
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com'];
const PUSH_HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com'];

export function isPushEndpoint(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOSTS.includes(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export type PushTarget = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Sends one encrypted message. Throws with `statusCode` 404/410 when the device is gone. */
export type PushSender = { send(target: PushTarget, message: PushMessage, ttlSeconds: number): Promise<void> };

export type PushConfig = { publicKey: string; privateKey: string; subject: string };

/** What goes to the push service: shared by the sender and its test (which decrypts it). */
export function pushRequest(config: PushConfig, message: PushMessage, ttlSeconds: number): { payload: string; options: webpush.RequestOptions } {
  const nearby = message.tag.startsWith('listing-');
  const order = message.tag.startsWith('order-');
  return {
    payload: JSON.stringify(message),
    options: {
      TTL: ttlSeconds,
      vapidDetails: { subject: config.subject, publicKey: config.publicKey, privateKey: config.privateKey },
      // Newer alerts replace older undelivered ones on a phone that was off:
      // all nearby-food alerts share one topic; each order has its own.
      topic: nearby ? 'nearby' : order ? message.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) : 'test',
      // Food goes quickly: a phone saving battery delays "normal" pushes.
      urgency: nearby || order ? 'high' : 'normal',
      // A push service that hangs must not hold up everyone else's alerts.
      timeout: 10_000,
    },
  };
}

/** The real sender (web-push, VAPID). The private key never leaves the server. */
export function webPushSender(config: PushConfig): PushSender {
  return {
    async send(target, message, ttlSeconds) {
      const { payload, options } = pushRequest(config, message, ttlSeconds);
      await webpush.sendNotification(target, payload, options);
    },
  };
}

export type PushDeps = { repos: Repositories; sender: PushSender | null; now: () => Date };

const statusOf = (err: unknown) => (err as { statusCode?: number } | null)?.statusCode;

export type DeliveryResult = { ok: true } | { ok: false; gone: boolean; status?: number };

/** Sends one message and says what happened; forgets devices the push service says are gone. */
export async function deliverTo(deps: PushDeps, target: PushTarget, message: PushMessage, ttlSeconds: number): Promise<DeliveryResult> {
  if (!deps.sender) return { ok: false, gone: false };
  try {
    await deps.sender.send(target, message, ttlSeconds);
    return { ok: true };
  } catch (err) {
    const status = statusOf(err);
    const host = new URL(target.endpoint).hostname;
    if (status === 404 || status === 410) {
      await deps.repos.push.removeEndpoint(target.endpoint);
      return { ok: false, gone: true, status };
    }
    if (status === 401 || status === 403) {
      // The push service did not accept our VAPID signature for this device: the
      // server's keys are not one pair, or the device subscribed with older keys
      // (the app renews such devices when they next open their settings).
      console.error('[push] refused our VAPID key', { status, host });
    } else console.error('[push] send failed', { status, host });
    return { ok: false, gone: false, status };
  }
}

/** Sends, and forgets devices the push service says are gone. True if sent. */
export async function deliver(deps: PushDeps, target: PushTarget, message: PushMessage, ttlSeconds: number): Promise<boolean> {
  return (await deliverTo(deps, target, message, ttlSeconds)).ok;
}


/**
 * Tells devices near a new listing. Each device: within its own radius, not
 * the business that posted it, wants this kind (and veg, if it said so),
 * belongs to someone allowed to take it (donations: verified NGOs; sales:
 * buyers and NGOs, the same rules as claiming), and has not had an alert in
 * the last PUSH_GAP_MINUTES (one guarded update, so two listings at once
 * cannot both alert it). Returns how many were sent.
 */
export async function notifyNearby(deps: PushDeps, listing: Listing): Promise<number> {
  if (!deps.sender) return 0;
  const now = deps.now();
  const nowIso = now.toISOString();
  const notBefore = new Date(now.getTime() - PUSH_GAP_MINUTES * 60_000).toISOString();
  // Keep the alert only while the food can still be picked up (1 min to 4 h).
  const until = Date.parse(listing.pickupUntil ?? listing.availableUntil);
  const ttl = Math.max(60, Math.min(4 * 3600, Math.floor((until - now.getTime()) / 1000)));
  const action: Action = listing.kind === 'donation' ? 'claim_donation' : 'buy_sale';

  const wanted = (await deps.repos.push.near(listing.location, PUSH_MAX_KM)).filter(
    (device) =>
      device.distanceKm <= device.radiusKm &&
      device.userId !== listing.ownerId &&
      (listing.kind === 'donation' ? device.donations : device.sales) &&
      (!device.vegOnly || listing.foodType === 'veg')
  );
  const one = async (device: (typeof wanted)[number]) => {
    if (!can(await deps.repos.users.findById(device.userId), action)) return false;
    if (!(await deps.repos.push.claimSendSlot(device.id, nowIso, notBefore))) return false;
    return deliver(deps, device, nearbyMessage(device.language, listing, device.distanceKm), ttl);
  };
  let sent = 0;
  for (let i = 0; i < wanted.length; i += PUSH_PARALLEL) {
    sent += (await Promise.all(wanted.slice(i, i + PUSH_PARALLEL).map(one))).filter(Boolean).length;
  }
  return sent;
}

/** Tells the right person about their order, on every device where they turned order notifications on. */
export async function notifyOrder(deps: PushDeps, event: OrderEvent): Promise<number> {
  if (!deps.sender) return 0;
  const userId = event.kind === 'reserved' || event.kind === 'cancelledByClaimant' || event.kind === 'refused' ? event.claim.ownerId : event.claim.claimantId;
  const until = Date.parse(event.claim.pickupUntil ?? event.claim.availableUntil);
  const ttl = Math.max(60, Math.min(4 * 3600, Math.floor((until - deps.now().getTime()) / 1000)));
  let sent = 0;
  for (const device of await deps.repos.push.listForUser(userId)) {
    if (!device.orders) continue;
    if (await deliver(deps, device, orderMessage(device.language, event), ttl)) sent += 1;
  }
  return sent;
}
