import { ENV } from '../../config/env';
import { request } from './client';

/**
 * Photos.
 *
 * The picker hands back a `data:image/jpeg;base64,...` string. That is fine
 * on the device — demo mode keeps it in local storage and shows it straight
 * from there — but it must never be what gets saved to the backend.
 *
 * One photo is roughly 160 KB as base64. Stored on the item, a kitchen with
 * fifty things would return nearly 8 MB on every single app open, and the
 * free database tier fills up at about three thousand photos. So against a
 * live backend the image is uploaded first and only the URL is saved.
 *
 * In demo mode there is nowhere to upload to, so the data URI is kept as-is
 * — the whole demo lives on the phone.
 */
export const mediaApi = {
  /**
   * Returns something safe to store on an item.
   *
   * Pass anything the picker produced; a value that is already a URL is
   * handed straight back, so callers do not have to know the difference.
   */
  async toStorableUrl(image: string | undefined): Promise<string | undefined> {
    if (!image) return undefined;

    // Already a URL — an existing photo being re-saved, or a barcode lookup
    // that came with a product image.
    if (!image.startsWith('data:')) return image;

    if (ENV.DEMO_MODE) return image;

    const { url } = await request<{ url: string }>('/media/upload', {
      method: 'POST',
      body: { image },
    });
    return url;
  },
};
