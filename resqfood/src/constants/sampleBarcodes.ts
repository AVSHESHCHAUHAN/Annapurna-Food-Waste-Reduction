/**
 * Real barcodes, for testing the scanner without a camera.
 *
 * These are not mock data: tapping one runs the same live Open Food Facts
 * lookup the camera does. That matters, because the old list was eight
 * invented codes that existed nowhere — so the scanner "worked" perfectly in
 * the demo and failed on the first real tin of anything.
 *
 * Open Food Facts is crowd-sourced, so a product can be removed or renamed.
 * A sample that stops resolving is not a bug in the app — it takes the
 * not-found path, which is exactly what it should do.
 */
export const SAMPLE_BARCODES: { barcode: string; label: string }[] = [
  { barcode: '3017620422003', label: 'Nutella' },
  { barcode: '5449000000996', label: 'Coca-Cola' },
  { barcode: '5449000131805', label: 'Coke Zero' },
  { barcode: '7622210449283', label: 'Oreo' },
  { barcode: '8000500310427', label: 'Kinder' },
];

/**
 * A well-formed barcode that is deliberately not in any database, so the
 * "not found, type it in instead" path can be tried on purpose.
 */
export const UNKNOWN_BARCODE = '8901999999999';
