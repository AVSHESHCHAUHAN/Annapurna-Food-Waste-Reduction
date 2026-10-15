import { request } from './client';
import { productApi } from './productApi';
import type { ScannedProduct, DetectedItem } from '../../types';

/**
 * Scanning API.
 *
 * Barcode lookup is REAL in every mode, demo included. It hits Open Food
 * Facts, which is free and unauthenticated, so there is no key to protect
 * and no reason to fake it — a mock catalogue of eight barcodes looks like a
 * broken scanner the moment anyone points it at an actual tin.
 *
 * Receipt OCR and photo recognition cannot work the same way. They need a
 * paid vision provider, and that key can never live in the app, so they need
 * the backend to exist first. Until then they are not shipped at all rather
 * than returning invented items for whatever you photographed.
 */
export const scannerApi = {
  lookupBarcode(barcode: string): Promise<ScannedProduct> {
    // Straight to Open Food Facts in live mode too: it needs no key, so there
    // is nothing for the backend to protect. Routing through our own
    // `/products` route can come back when that route exists and adds
    // something (a cache, our own catalogue of Indian products) — until then
    // calling it only turned every live scan into "not found".
    return productApi.lookup(barcode);
  },

  scanReceipt(imageBase64: string): Promise<DetectedItem[]> {
    return request<DetectedItem[]>('/scan/receipt', { method: 'POST', body: { image: imageBase64 } });
  },

  recognizePhoto(imageBase64: string): Promise<DetectedItem[]> {
    return request<DetectedItem[]>('/scan/photo', { method: 'POST', body: { image: imageBase64 } });
  },
};
