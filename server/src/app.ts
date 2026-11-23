import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { isAllowedOrigin } from './config/origins.js';
import { LogMailer, type Mailer } from './services/email/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { authRoutes } from './routes/auth.js';
import { inventoryRoutes } from './routes/inventory.js';
import { aiRoutes } from './routes/ai.js';
import { mediaRoutes } from './routes/media.js';
import type { Repositories } from './db/repositories.js';

/**
 * Builds the Express app around a set of repositories.
 *
 * A factory rather than a module-level `app` so the tests can hand it an
 * in-memory store and exercise every route without a database — which is the
 * only reason the route logic can be verified at all.
 *
 * The version prefix matters: the app builds its URLs as
 * `${API_BASE_URL}/${API_VERSION}${path}`, so these must mount under `/v1`
 * or nothing lines up.
 */
export type AppOptions = {
  /** Sign-in attempts allowed per IP per 15 minutes. */
  authRateLimit?: number;
  /** Code emails allowed per address per hour. */
  emailRateLimit?: number;
  /** Where emails go. Tests pass a MemoryMailer and read the codes from it. */
  mailer?: Mailer;
  /** The current time. Tests move it forward to expire codes and tokens. */
  clock?: () => Date;
};

export function createApp(repos: Repositories, options: AppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  app.use(
    cors({
      // Credentials (the sign-in cookie) are allowed, so origins must be an
      // exact allow-list — never "reflect whoever asks". Requests with no
      // Origin (curl, server-to-server) carry no browser cookies to misuse.
      origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
      credentials: true,
    })
  );

  // Photos reach /media/upload as data URIs, so the default 100kb limit
  // rejects a real one. Capped well below what would let someone fill the
  // disk with a single request. Note this is the only route that should
  // carry an image — everything else stores the URL it returns.
  app.use(express.json({ limit: '6mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, store: repos.kind, env: env.nodeEnv });
  });

  const v1 = express.Router();
  v1.use(
    '/auth',
    authRoutes(repos, {
      attemptLimit: options.authRateLimit,
      emailLimit: options.emailRateLimit,
      mailer: options.mailer ?? new LogMailer(),
      now: options.clock ?? (() => new Date()),
    })
  );
  v1.use('/inventory', inventoryRoutes(repos));
  v1.use('/ai', aiRoutes(repos));
  v1.use('/media', mediaRoutes(repos));

  app.use('/v1', v1);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
