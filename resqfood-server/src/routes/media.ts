import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { uploadImage } from '../services/media/cloudinary.js';
import { ApiError } from '../utils/errors.js';
import type { Repositories } from '../db/repositories.js';

/**
 * POST /v1/media/upload — turns a photo into a URL.
 *
 * The app sends the `data:` URI its picker produced and gets back
 * `{ url }`, which is what it then saves on the item. The database only ever
 * holds that URL; see `services/media/cloudinary.ts` for why that matters.
 */

/** Roughly 3 MB of actual image once base64's third is taken off. */
const MAX_DATA_URI_CHARS = 4_000_000;

const uploadSchema = z.object({
  image: z
    .string()
    .min(32, 'That image is empty.')
    .max(MAX_DATA_URI_CHARS, 'That photo is too large. Take it again at a lower quality.')
    .refine((v) => v.startsWith('data:image/'), { message: 'That is not an image.' }),
});

export function mediaRoutes(repos: Repositories): Router {
  const router = Router();
  router.use(requireAuth(repos));

  // Uploads cost storage and bandwidth on our account, so they are limited
  // per account rather than per IP.
  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => currentUser(req).id,
    message: { message: 'That is a lot of photos this hour. Try again shortly.' },
  });

  router.post('/upload', limiter, async (req, res, next) => {
    try {
      const { image } = uploadSchema.parse(req.body);
      const me = currentUser(req);
      const result = await uploadImage(image, me.id);
      res.status(201).json({ url: result.url, bytes: result.bytes });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

/**
 * Rejects a base64 image where a URL belongs.
 *
 * Used by the inventory and listing routes. Without it, an older build of the
 * app — or a hand-rolled request — quietly writes a 160 KB string into the
 * document, and nobody notices until `GET /inventory` is returning several
 * megabytes per app open and the Atlas tier is full.
 *
 * It fails loudly instead, naming the upload route.
 */
export function assertNotDataUri(imageUrl: string | undefined, field = 'imageUrl'): void {
  if (!imageUrl) return;
  if (imageUrl.startsWith('data:')) {
    throw ApiError.badRequest(
      'Upload the photo to /media/upload first and save the URL it returns. Images are not stored in the database.',
      field
    );
  }
}
