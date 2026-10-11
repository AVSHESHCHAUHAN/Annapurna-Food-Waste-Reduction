/**
 * Distance maths for the marketplace.
 *
 * The real backend will do this with a MongoDB 2dsphere index and $geoNear,
 * which is both faster and correct over large distances. This is the same
 * calculation done on the device so demo mode behaves identically — and so
 * the UI has something honest to sort by before the backend exists.
 *
 * Distance is always COMPUTED from coordinates, never stored on a listing.
 * A stored distance would be wrong for every user except the one it was
 * saved for.
 */

export type Coords = { lat: number; lng: number };

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in kilometres. */
export function distanceKm(a: Coords, b: Coords): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * How far away, written the way a person would say it.
 *
 * Under a kilometre is given in metres rounded to the nearest 50, because
 * "480 m" implies a precision that a phone's location does not have.
 */
export function formatDistance(km: number): string {
  if (km < 1) {
    const metres = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${metres} m`;
  }
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/** The radius the app searches by default, from the original brief. */
export const DEFAULT_RADIUS_KM = 11;

export const RADIUS_OPTIONS = [3, 5, 11, 25] as const;
export type RadiusOption = (typeof RADIUS_OPTIONS)[number];
