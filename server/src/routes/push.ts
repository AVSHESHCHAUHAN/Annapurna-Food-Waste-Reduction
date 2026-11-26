import { Router } from 'express';
import { z } from 'zod';
import type { PushSubscriptionRecord, Repositories } from '../db/repositories.js';
import { can } from '../config/permissions.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { RADII } from '../services/market.js';
import { deliver, deliverTo, isPushEndpoint, testMessage, type PushDeps } from '../services/push/index.js';
import { ApiError } from '../utils/errors.js';

/** Devices per person (phone, laptop, …); the oldest goes when a sixth signs up. */
const MAX_DEVICES = 5;
/** One test alert per person per this many seconds. */
const TEST_GAP_SECONDS = 30;

// Browsers send keys as base64url, normally unpadded; web-push reads either.
const base64url = (min: number, max: number) => z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${min},${max}}={0,2}$`));

// No z.array anywhere (zod advisory, CLAUDE.md): kinds are two booleans.
const subscriptionBody = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, { message: 'That is not a push service address.' }),
  keys: z.object({ p256dh: base64url(40, 200), auth: base64url(8, 100) }),
  location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  radiusKm: z.number().refine((n) => (RADII as readonly number[]).includes(n), { message: 'Choose 3, 5, 8, 11 or 14 km.' }),
  donations: z.boolean(),
  sales: z.boolean(),
  vegOnly: z.boolean(),
  // Older app versions do not send it: their devices hear about their own orders too.
  orders: z.boolean().default(true),
  language: z.enum(['en', 'hi']),
});

const endpointBody = z.object({ endpoint: z.string().max(1000) });
// Newer apps test only the device they are on, and are told what happened.
const testBody = z.object({ endpoint: z.string().max(1000).optional() });

/** What the app sees of a device: its settings, never its keys or point. */
function publicDevice(d: PushSubscriptionRecord) {
  return { endpoint: d.endpoint, radiusKm: d.radiusKm, donations: d.donations, sales: d.sales, vegOnly: d.vegOnly, orders: d.orders, language: d.language };
}

/** Food alerts (Web Push). `publicKey` is null when the server has no VAPID keys. */
export function pushRoutes(repos: Repositories, deps: PushDeps & { publicKey: string | null }): Router {
  const router = Router();
  const lastTest = new Map<string, number>();
  const pushOff = () => new ApiError('Alerts are not set up on this server yet.', 503, undefined, 'push_off');

  // Public: the browser needs it to subscribe. It is a public key.
  router.get('/key', (_req, res, next) => {
    if (!deps.publicKey) return next(pushOff());
    res.json({ publicKey: deps.publicKey });
  });

  // Every signed-in person may hear about their own orders; food posted
  // nearby only for those who may take food (checked when subscribing).
  router.use(requireAuth(repos, deps.now));

  router.get('/subscriptions', async (req, res, next) => {
    try {
      res.json({ items: (await repos.push.listForUser(currentUser(req).id)).map(publicDevice) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/subscriptions', async (req, res, next) => {
    try {
      if (!deps.sender) throw pushOff();
      const input = subscriptionBody.parse(req.body);
      const user = currentUser(req);
      if ((input.donations || input.sales) && !can(user, 'get_food_alerts')) {
        throw new ApiError('Only buyers and NGOs get alerts about food nearby.', 403, undefined, 'wrong_role');
      }
      if (input.donations && user.accountType !== 'ngo') throw new ApiError('Donations go only to NGOs.', 400, 'donations', 'donations_ngo_only');
      if (!input.donations && !input.sales && !input.orders) throw new ApiError('Choose at least one kind of notification.', 400, 'sales', 'nothing_chosen');
      const mine = await repos.push.listForUser(user.id);
      if (!mine.some((d) => d.endpoint === input.endpoint) && mine.length >= MAX_DEVICES) {
        const oldest = [...mine].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
        if (oldest) await repos.push.remove(user.id, oldest.endpoint);
      }
      // About 1 km: enough to match "food within 3 km", never where someone lives.
      const location = { lat: Number(input.location.lat.toFixed(2)), lng: Number(input.location.lng.toFixed(2)) };
      const saved = await repos.push.upsert({ ...input, location, userId: user.id }, deps.now().toISOString());
      res.status(201).json(publicDevice(saved));
    } catch (err) {
      next(err);
    }
  });

  router.delete('/subscriptions', async (req, res, next) => {
    try {
      const { endpoint } = endpointBody.parse(req.body);
      await repos.push.remove(currentUser(req).id, endpoint);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  router.post('/test', async (req, res, next) => {
    try {
      if (!deps.sender) throw pushOff();
      const { endpoint } = testBody.parse(req.body ?? {});
      const user = currentUser(req);
      const devices = await repos.push.listForUser(user.id);
      const device = endpoint === undefined ? null : devices.find((d) => d.endpoint === endpoint);
      // The server does not know this device (it was forgotten, or saved under another account): it hears nothing.
      if (endpoint !== undefined && !device) throw new ApiError('This device is not set up for notifications.', 404, undefined, 'device_unknown');
      const now = deps.now().getTime();
      if (now - (lastTest.get(user.id) ?? 0) < TEST_GAP_SECONDS * 1000) throw new ApiError('Wait a moment before another test.', 429, undefined, 'too_soon');
      for (const [id, at] of lastTest) if (now - at >= TEST_GAP_SECONDS * 1000) lastTest.delete(id);
      lastTest.set(user.id, now);
      if (device) {
        const r = await deliverTo(deps, device, testMessage(device.language), 300);
        // 'gone': the push service no longer knows this device; 'refused': it would not take our message.
        return void res.json({ sent: r.ok ? 1 : 0, result: r.ok ? 'sent' : r.gone ? 'gone' : 'refused' });
      }
      let sent = 0;
      for (const d of devices) if (await deliver(deps, d, testMessage(d.language), 300)) sent += 1;
      res.json({ sent });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
