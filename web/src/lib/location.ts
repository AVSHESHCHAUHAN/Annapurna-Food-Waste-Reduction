import type { LatLng } from '../utils/geo';

/**
 * A generous box around India (mainland and islands). The server refuses
 * pickup points outside it too: it also catches latitude and longitude
 * swapped, which would otherwise put the food in the sea, silently.
 */
export function inIndia(p: LatLng): boolean {
  return p.lat >= 6 && p.lat <= 37.5 && p.lng >= 68 && p.lng <= 97.5;
}

const NUMBER = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
// "28.4089, 77.3178" — on its own, as people copy it from Google Maps.
const BARE = new RegExp(String.raw`^\s*${NUMBER}\s*,\s*${NUMBER}\s*$`);
// Google Maps links: …/@28.4089,77.3178,17z  ?q=… query=… ll=… destination=… center=…
const AT = new RegExp(String.raw`@${NUMBER},${NUMBER}`);
const PARAM = new RegExp(String.raw`[?&](?:q|query|ll|destination|center|daddr)=(?:loc:)?${NUMBER}(?:,|%2C)\s*${NUMBER}`, 'i');
// The place's own pin inside a long link: …!3d28.4089!4d77.3178
const PIN = new RegExp(String.raw`!3d${NUMBER}!4d${NUMBER}`);

/**
 * Reads a pickup point from what a business pastes: coordinates, or a full
 * Google Maps link. Short share links (maps.app.goo.gl) only redirect, and a
 * web page cannot follow them: for those it returns 'short-link', so the
 * screen can say to open the link and copy the coordinates instead.
 */
export function parseLocation(text: string): LatLng | 'short-link' | null {
  const raw = text.trim();
  if (!raw) return null;
  if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(raw)) return 'short-link';
  // The place's own pin beats the map's centre (@…) when a link has both.
  for (const pattern of [BARE, PIN, PARAM, AT]) {
    const m = pattern.exec(raw);
    if (!m) continue;
    const p = { lat: Number(m[1]), lng: Number(m[2]) };
    if (Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) return p;
  }
  return null;
}

/** Opens Google Maps on this exact point, so the business can see it is right. No key needed. */
export const mapsViewUrl = (p: LatLng) => `https://www.google.com/maps/search/?api=1&query=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/**
 * A precise, fresh reading from the phone (GPS where it has one), for a
 * pickup point: not the rough, cached kind used to sort a list.
 */
export function preciseLocation(): Promise<{ point: LatLng; accuracyM: number }> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('unsupported'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ point: { lat: p.coords.latitude, lng: p.coords.longitude }, accuracyM: Math.round(p.coords.accuracy) }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}

/** Beyond this, the reading is too rough for someone to find the shop. */
export const ROUGH_METRES = 150;
