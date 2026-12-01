import { Router } from 'express';
import { z } from 'zod';
import type { BusinessProfileInput, Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/permissions.js';
import { RADII } from '../services/market.js';
import { BUSINESS_FEATURES, BUSINESS_TYPES, CUISINES, PAYMENT_OPTIONS, WEEKDAYS, type DayHours, type Weekday } from '../types/index.js';
import { indianMobile, isClock, isGstin, isPin, isPlatformLink } from '../utils/business.js';
import { businessStanding } from '../services/quality.js';
import { ApiError } from '../utils/errors.js';
import { forViewer } from './market.js';

// No z.array anywhere (zod advisory, CLAUDE.md): lists arrive as named yes/no flags.
const flags = (keys: readonly string[]) => z.object(Object.fromEntries(keys.map((k) => [k, z.boolean().optional()]))).strict();
const chosen = <T extends string>(keys: readonly T[], set: Record<string, boolean | undefined>): T[] => keys.filter((k) => set[k] === true);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const day = z.object({ closed: z.boolean(), open: z.string().max(5).optional(), close: z.string().max(5).optional() });

const profileBody = z.object({
  name: z.string().trim().min(2, 'Enter the business name.').max(120),
  type: z.enum(BUSINESS_TYPES),
  cuisines: flags(CUISINES),
  address: z.string().trim().min(5, 'Enter the full address.').max(300),
  landmark: optionalText(120),
  area: z.string().trim().min(2, 'Enter the area.').max(80),
  city: z.string().trim().min(2, 'Enter the city.').max(60),
  state: z.string().trim().min(2, 'Enter the state.').max(60),
  pin: z.string().trim().max(10),
  // India only: also catches latitude and longitude swapped.
  location: z.object({ lat: z.number().min(6).max(37.5), lng: z.number().min(68).max(97.5) }, { invalid_type_error: 'Set the location.' }),
  hours: z.object(Object.fromEntries(WEEKDAYS.map((d) => [d, day]))),
  holidays: optionalText(200),
  phone: z.string().max(20),
  whatsapp: optionalText(20),
  gstin: optionalText(20),
  features: flags(BUSINESS_FEATURES),
  payments: flags(PAYMENT_OPTIONS),
  zomatoUrl: optionalText(300),
  swiggyUrl: optionalText(300),
});

const bad = (message: string, field: string, code: string) => new ApiError(message, 400, field, code);

/** Turns the form into a profile, or says exactly which field is wrong. */
export function parseProfile(body: unknown): BusinessProfileInput {
  const input = profileBody.parse(body);
  if (!isPin(input.pin)) throw bad('Enter the 6-digit PIN code.', 'pin', 'pin_invalid');
  const phone = indianMobile(input.phone);
  if (!phone) throw bad('Enter a 10-digit mobile number.', 'phone', 'phone_invalid');
  const whatsapp = input.whatsapp === undefined ? undefined : indianMobile(input.whatsapp);
  if (whatsapp === null) throw bad('Enter a 10-digit WhatsApp number.', 'whatsapp', 'whatsapp_invalid');
  if (input.gstin !== undefined && !isGstin(input.gstin)) throw bad('That GSTIN is not valid. Check all 15 characters.', 'gstin', 'gstin_invalid');
  if (input.zomatoUrl !== undefined && !isPlatformLink(input.zomatoUrl, 'zomato')) throw bad('Paste your page link from zomato.com.', 'zomatoUrl', 'link_invalid');
  if (input.swiggyUrl !== undefined && !isPlatformLink(input.swiggyUrl, 'swiggy')) throw bad('Paste your page link from swiggy.com.', 'swiggyUrl', 'link_invalid');

  const hours = {} as Record<Weekday, DayHours>;
  for (const d of WEEKDAYS) {
    const h = (input.hours as Record<string, z.infer<typeof day>>)[d] as z.infer<typeof day>;
    if (h.closed) hours[d] = { closed: true };
    else if (h.open && h.close && isClock(h.open) && isClock(h.close) && h.open !== h.close) hours[d] = { closed: false, open: h.open, close: h.close };
    else throw bad('Set the opening and closing time (or mark the day closed).', `hours.${d}`, 'hours_invalid');
  }
  if (WEEKDAYS.every((d) => hours[d].closed)) throw bad('Open at least one day a week.', 'hours', 'hours_none_open');
  const payments = chosen(PAYMENT_OPTIONS, input.payments);
  if (!payments.length) throw bad('Choose how people can pay.', 'payments', 'payments_missing');

  return {
    name: input.name,
    type: input.type,
    cuisines: chosen(CUISINES, input.cuisines),
    address: input.address,
    ...(input.landmark ? { landmark: input.landmark } : {}),
    area: input.area,
    city: input.city,
    state: input.state,
    pin: input.pin.trim(),
    location: input.location,
    hours,
    ...(input.holidays ? { holidays: input.holidays } : {}),
    phone,
    ...(whatsapp ? { whatsapp } : {}),
    ...(input.gstin ? { gstin: input.gstin.trim().toUpperCase() } : {}),
    features: chosen(BUSINESS_FEATURES, input.features),
    payments,
    ...(input.zomatoUrl ? { zomatoUrl: input.zomatoUrl } : {}),
    ...(input.swiggyUrl ? { swiggyUrl: input.swiggyUrl } : {}),
  };
}

/**
 *   GET /business/profile   the business's own profile (all fields)
 *   PUT /business/profile   writes it (the business name on the account follows)
 */
export function businessProfileRoutes(repos: Repositories, deps: { now: () => Date }): Router {
  const router = Router();
  router.use(requireAuth(repos, deps.now), requirePermission('edit_business_profile'));

  router.get('/profile', async (req, res, next) => {
    try {
      const own = await repos.businesses.findOwn(currentUser(req).id);
      if (!own) throw new ApiError('No business profile yet.', 404, undefined, 'no_profile');
      res.json(own);
    } catch (err) {
      next(err);
    }
  });

  router.put('/profile', async (req, res, next) => {
    try {
      const me = currentUser(req);
      const saved = await repos.businesses.save(me.id, parseProfile(req.body), deps.now().toISOString());
      if (me.businessName !== saved.name) await repos.users.update(me.id, { businessName: saved.name });
      res.json(saved);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

const point = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

/**
 *   GET /businesses?lat&lng&radiusKm&q   verified businesses nearby, nearest first
 *   GET /businesses/:id?lat&lng          one business and its live food
 * Public parts only (publicBusiness); a business sees its own page even before it is verified.
 */
export function businessDirectoryRoutes(repos: Repositories, deps: { now: () => Date }): Router {
  const router = Router();
  router.use(requireAuth(repos, deps.now));

  const isVerified = async (userId: string) => {
    const user = await repos.users.findById(userId);
    return !!user && !user.deletedAt && user.accountType === 'business' && user.verificationStatus === 'verified';
  };

  router.get('/', async (req, res, next) => {
    try {
      const viewer = point.parse(req.query);
      const radiusKm = z.coerce.number().parse(req.query.radiusKm ?? 14);
      if (!RADII.includes(radiusKm as (typeof RADII)[number])) throw ApiError.badRequest('Choose 3, 5, 8, 11 or 14 km.', 'radiusKm');
      const q = z.string().max(60).optional().parse(req.query.q) ?? '';
      const found = await repos.businesses.search(viewer, radiusKm, q, 30);
      const verified = await Promise.all(found.map((b) => isVerified(b.id)));
      res.json({ items: found.filter((_, i) => verified[i]).map((b) => ({ ...b, verified: true })) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const me = currentUser(req).id;
      const id = z.string().max(64).parse(req.params.id);
      const business = await repos.businesses.findPublic(id);
      const verified = business ? await isVerified(id) : false;
      if (!business || (!verified && id !== me)) throw new ApiError('Business not found.', 404, undefined, 'not_found');
      const nowIso = deps.now().toISOString();
      const live = (await repos.listings.listByOwner(id)).filter((l) => l.status === 'active' && l.availableUntil > nowIso && l.remainingQuantity > 0);
      res.json({ ...business, verified, ...(await businessStanding(repos, id)), listings: live.map((l) => forViewer(l, me)) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
