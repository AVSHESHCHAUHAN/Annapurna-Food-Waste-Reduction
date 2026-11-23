import { createHash } from 'node:crypto';
import { ApiError } from '../../utils/errors.js';

/**
 * Photo uploads.
 *
 * WHY THIS EXISTS AT ALL: the app produces photos as `data:image/jpeg;base64`
 * strings, and the obvious thing — dropping that string straight into the
 * document's `imageUrl` — is a trap that only shows up once people use it.
 *
 *   one photo as base64        ~160 KB
 *   GET /inventory, 50 items    ~7.8 MB, on every single app open
 *   Atlas free tier (512 MB)    full at roughly 3,000 photos
 *
 * On Indian mobile data that is a broken app. So images go to a CDN and the
 * database stores a URL of about a hundred bytes — which is also how they
 * get resized, cached and served from somewhere near the user, none of which
 * an Express server streaming base64 out of Mongo can do.
 *
 * Written against the REST API rather than the SDK: one endpoint, and no
 * dependency to update.
 */

// Cloudinary is replaced by Azure Blob Storage in phase 2; the folder keeps
// its old name until then so existing photo URLs stay valid.
const FOLDER = 'resqfood';

/** Capped on the way out. Nobody needs a 4000px photo of a tomato. */
const DELIVERY = 'f_auto,q_auto,w_800,c_limit';

const TIMEOUT_MS = 30_000;

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

function config(): CloudinaryConfig {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError('Photo uploads are not configured on this server yet.', 503);
  }
  return { cloudName, apiKey, apiSecret };
}

export function uploadsConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

/**
 * Cloudinary's signature: every signed parameter, sorted by key, joined as
 * `k=v&k=v`, with the api_secret appended, then SHA-1. `file`, `api_key` and
 * `resource_type` are excluded — signing them is the usual reason a correct
 * looking upload comes back "Invalid Signature".
 */
function sign(params: Record<string, string>, apiSecret: string): string {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(payload + apiSecret).digest('hex');
}

export type UploadResult = {
  /** What goes in the database. */
  url: string;
  /** Kept so the image can be deleted later when the item is. */
  publicId: string;
  bytes: number;
};

/**
 * Uploads a `data:` URI and returns a delivery URL.
 *
 * Cloudinary accepts a data URI as `file` directly, so the base64 never has
 * to be decoded here — it goes from the request straight out again.
 */
export async function uploadImage(dataUri: string, ownerId: string): Promise<UploadResult> {
  const { cloudName, apiKey, apiSecret } = config();

  if (!dataUri.startsWith('data:image/')) {
    throw ApiError.badRequest('That is not an image.', 'image');
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const signed: Record<string, string> = {
    folder: `${FOLDER}/${ownerId}`,
    timestamp,
    // Resized once, on the way in, so the stored original is not a 5 MB
    // camera file sitting in the account forever.
    transformation: 'c_limit,w_1200,q_auto:good',
  };

  const body = new URLSearchParams({
    ...signed,
    file: dataUri,
    api_key: apiKey,
    signature: sign(signed, apiSecret),
  });

  let payload: { secure_url?: string; public_id?: string; bytes?: number; error?: { message?: string } };
  try {
    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    payload = (await response.json()) as typeof payload;

    if (!response.ok || !payload.secure_url || !payload.public_id) {
      // Logged for us; the client gets nothing specific, because provider
      // errors quote request parameters.
      console.error('[media] upload failed', response.status, payload.error);
      throw new ApiError('That photo could not be saved. Try again.', 502);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error('[media] upload error', err);
    throw new ApiError('Could not save that photo right now. Try again.', 503);
  }

  // Transformations go into the path, so the URL itself asks for a sensible
  // size and format — no second API call, and the CDN caches each variant.
  const url = payload.secure_url.replace('/image/upload/', `/image/upload/${DELIVERY}/`);

  return { url, publicId: payload.public_id, bytes: payload.bytes ?? 0 };
}

/** Removes an image, for when the item it belonged to is deleted. */
export async function deleteImage(publicId: string): Promise<void> {
  const { cloudName, apiKey, apiSecret } = config();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signed = { public_id: publicId, timestamp };

  try {
    await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
      method: 'POST',
      body: new URLSearchParams({
        ...signed,
        api_key: apiKey,
        signature: sign(signed, apiSecret),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    // A leftover image costs a few kilobytes. Failing the user's delete
    // because the CDN was slow costs them their action.
    console.error('[media] delete failed', publicId, err);
  }
}
