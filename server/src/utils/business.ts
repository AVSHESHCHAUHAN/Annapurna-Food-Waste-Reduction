import type { BusinessProfile, PublicBusiness } from '../types/index.js';

/** What anyone may see of a business: never the street address, landmark, phone, WhatsApp or GSTIN. */
export function publicBusiness(p: BusinessProfile, distanceKm?: number): PublicBusiness {
  return {
    id: p.userId,
    name: p.name,
    type: p.type,
    cuisines: p.cuisines,
    area: p.area,
    city: p.city,
    hours: p.hours,
    ...(p.holidays ? { holidays: p.holidays } : {}),
    features: p.features,
    payments: p.payments,
    ...(p.zomatoUrl ? { zomatoUrl: p.zomatoUrl } : {}),
    ...(p.swiggyUrl ? { swiggyUrl: p.swiggyUrl } : {}),
    location: p.location,
    verified: false,
    ...(distanceKm === undefined ? {} : { distanceKm }),
  };
}

/**
 * Checks for a business's own details (registration). Each is a format or
 * checksum check only: it proves the number is well-formed, not that it is
 * registered. Admins check the documents.
 */

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * A GSTIN: 2-digit state code, the 10-character PAN, the entity number, 'Z',
 * and a check character (base 36, weights 1 and 2 alternating).
 */
export function isGstin(raw: string): boolean {
  const gstin = raw.trim().toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const product = GSTIN_CHARS.indexOf(gstin[i] as string) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}

/** An Indian PIN code: 6 digits, never starting with 0. */
export const isPin = (raw: string) => /^[1-9][0-9]{5}$/.test(raw.trim());

/**
 * An Indian mobile number, written however people write it (+91, 0, spaces,
 * dashes): the 10 digits starting 6–9, or null.
 */
export function indianMobile(raw: string): string | null {
  const digits = raw.replace(/[\s()-]/g, '').replace(/^(\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))/, '');
  return /^[6-9][0-9]{9}$/.test(digits) ? digits : null;
}

/** "HH:MM", 24-hour. */
export const isClock = (raw: string) => /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(raw);

/** Links a business may show: its own page on Zomato or Swiggy, nothing else. */
export function isPlatformLink(raw: string, platform: 'zomato' | 'swiggy'): boolean {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && (host === `${platform}.com` || host === `www.${platform}.com`);
  } catch {
    return false;
  }
}
