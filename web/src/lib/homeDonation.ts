import type { LatLng } from '../utils/geo';
import { inIndia } from './location';

/**
 * A household's donation: sealed packaged food or dry groceries, never
 * home-cooked. The same rules as the server (postHomeDonation).
 */
export const HOME_PICKUP_DAYS = 7;
export const HOME_LIVE_LIMIT = 5;
const IST_MS = 330 * 60_000;

export type HomeDraft = {
  title: string;
  photoCount: number;
  quantity: number;
  weightKg: number;
  /** YYYY-MM-DD, as printed on the pack. */
  bestBefore: string;
  pickupUntil: string;
  area: string;
  address: string;
  location: LatLng | null;
  checklistDone: boolean;
};

export type HomeField = 'title' | 'photos' | 'quantity' | 'weightKg' | 'bestBefore' | 'pickupUntil' | 'area' | 'address' | 'location' | 'checklist';
export type HomeError =
  | 'titleShort'
  | 'photosMissing'
  | 'quantityInvalid'
  | 'weightInvalid'
  | 'bestBeforePast'
  | 'pickupInvalid'
  | 'areaShort'
  | 'addressShort'
  | 'locationMissing'
  | 'locationOutside'
  | 'checklistIncomplete';

/** The last moment of a date in India. */
export const endOfIndianDay = (ymd: string) => Date.parse(`${ymd}T23:59:59.999Z`) - IST_MS;

export function validateHomeDonation(d: HomeDraft, now = Date.now()): Partial<Record<HomeField, HomeError>> {
  const e: Partial<Record<HomeField, HomeError>> = {};
  if (d.title.trim().length < 3) e.title = 'titleShort';
  if (d.photoCount < 1) e.photos = 'photosMissing';
  if (!Number.isInteger(d.quantity) || d.quantity < 1 || d.quantity > 100) e.quantity = 'quantityInvalid';
  if (!(d.weightKg >= 0.1 && d.weightKg <= 100)) e.weightKg = 'weightInvalid';
  const best = /^\d{4}-\d{2}-\d{2}$/.test(d.bestBefore) ? endOfIndianDay(d.bestBefore) : NaN;
  if (!Number.isFinite(best) || best <= now) e.bestBefore = 'bestBeforePast';
  const pickup = Date.parse(d.pickupUntil);
  if (!Number.isFinite(pickup) || pickup <= now || pickup > now + HOME_PICKUP_DAYS * 86_400_000 || (Number.isFinite(best) && pickup > best)) e.pickupUntil = 'pickupInvalid';
  if (d.area.trim().length < 3) e.area = 'areaShort';
  if (d.address.trim().length < 5) e.address = 'addressShort';
  if (!d.location) e.location = 'locationMissing';
  else if (!inIndia(d.location)) e.location = 'locationOutside';
  if (!d.checklistDone) e.checklist = 'checklistIncomplete';
  return e;
}
