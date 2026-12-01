import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { can } from '../config/permissions.js';
import type { Repositories } from '../db/repositories.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { sniffDocumentType, type DocumentStore } from '../services/documents/index.js';
import { ApiError } from '../utils/errors.js';

/**
 * Food photos (rule 11: never base64 in the database).
 *   POST /media/photo          { image: data URI }  -> 201 { url: "/v1/media/photos/<id>.jpg" }
 *   GET  /media/photos/:name   public, cached for a year (names never change)
 * Kept in a private container and served through here, so the storage
 * account never needs public access.
 */
const NAME = /^[0-9a-f-]{36}\.(?:jpg|png)$/;
/** Phones shrink photos before sending (web lib/images.ts); this is a ceiling. */
const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024;

export function photoRoutes(repos: Repositories, photos: DocumentStore, now: () => Date): Router {
  const router = Router();

  const uploads = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => currentUser(req).id,
    message: { message: 'Too many photos this hour. Try again later.' },
  });

  router.post('/photo', requireAuth(repos, now), uploads, async (req, res, next) => {
    try {
      const me = currentUser(req);
      if (!can(me, 'upload_food_photo')) throw new ApiError('Only people who post food upload photos.', 403, undefined, 'wrong_role');
      const { image } = z.object({ image: z.string().min(16).max(2_200_000) }).parse(req.body);
      const comma = image.indexOf(',');
      if (!image.startsWith('data:') || comma < 0) throw ApiError.badRequest('That photo could not be read.', 'image');
      const data = Buffer.from(image.slice(comma + 1), 'base64');
      if (data.length === 0 || data.length > MAX_PHOTO_BYTES) throw new ApiError('That photo is too large.', 413, 'image');
      const type = sniffDocumentType(data);
      if (type !== 'image/jpeg' && type !== 'image/png') throw ApiError.badRequest('Send a JPG or PNG photo.', 'image');
      const name = `${randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`;
      await photos.put(`photos/${name}`, data, type);
      res.status(201).json({ url: `/v1/media/photos/${name}` });
    } catch (err) {
      next(err);
    }
  });

  router.get('/photos/:name', async (req, res, next) => {
    try {
      if (!NAME.test(req.params.name)) throw ApiError.notFound();
      const photo = await photos.get(`photos/${req.params.name}`);
      if (!photo) throw ApiError.notFound();
      res.set({
        'Content-Type': photo.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        // The app (app.annapurna.my.id) is the same site as the server.
        'Cross-Origin-Resource-Policy': 'same-site',
      });
      res.send(photo.data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
