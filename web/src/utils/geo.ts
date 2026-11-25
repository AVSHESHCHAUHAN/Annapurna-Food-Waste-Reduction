/** Rule 4: distance is computed per request, never stored. */
export type LatLng = { lat: number; lng: number };

/** Used when the phone will not share its location. Faridabad, Haryana. */
export const DEFAULT_CENTER: LatLng = { lat: 28.4089, lng: 77.3178 };

/** Radius choices (km): default 8, never more than 14 (PLAN.md). */
export const RADII = [3, 5, 8, 11, 14] as const;
export type Radius = (typeof RADII)[number];
export const DEFAULT_RADIUS: Radius = 8;

/** Great-circle distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A point `km` away in direction `bearingDeg` (test data only). */
export function offset(from: LatLng, km: number, bearingDeg: number): LatLng {
  const R = 6371;
  const b = (bearingDeg * Math.PI) / 180;
  const lat1 = (from.lat * Math.PI) / 180;
  const lng1 = (from.lng * Math.PI) / 180;
  const d = km / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lng2 = lng1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: (lat2 * 180) / Math.PI, lng: (lng2 * 180) / Math.PI };
}

/** Directions in the phone's own maps app. */
export const directionsUrl = (to: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${to.lat.toFixed(6)},${to.lng.toFixed(6)}`;
