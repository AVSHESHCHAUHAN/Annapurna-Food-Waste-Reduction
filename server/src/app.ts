import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { isAllowedOrigin } from './config/origins.js';
import { LogMailer, type Mailer } from './services/email/index.js';
import { AzureMailer } from './services/email/azure.js';
import { MemoryDocumentStore, type DocumentStore } from './services/documents/index.js';
import { AzureDocumentStore } from './services/documents/azure.js';
import { accountRoutes } from './routes/account.js';
import { impactRoutes } from './routes/impact.js';
import { businessDirectoryRoutes, businessProfileRoutes } from './routes/business.js';
import { adminRoutes } from './routes/admin.js';
import { verificationRoutes } from './routes/verification.js';
import { claimRoutes, listingRoutes } from './routes/market.js';
import { photoRoutes } from './routes/photos.js';
import { pushRoutes } from './routes/push.js';
import type { Listing } from './types/index.js';
import type { OrderEvent } from './services/market.js';
import { notifyNearby, notifyOrder, webPushSender, type PushSender } from './services/push/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { authRoutes } from './routes/auth.js';
import { inventoryRoutes } from './routes/inventory.js';
import { aiRoutes } from './routes/ai.js';
import { recipeRoutes } from './routes/recipes.js';
import { claudeRecipes } from './services/recipes/claude.js';
import { geminiRecipes } from './services/recipes/gemini.js';
import type { RecipeModel } from './services/recipes/index.js';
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
  /** Addresses made admin when proved. Defaults to ADMIN_EMAILS. */
  adminEmails?: readonly string[];
  /** Where verification documents go. Defaults to DOCUMENTS_PROVIDER. */
  documents?: DocumentStore;
  /** Where food photos go. Same storage account, its own container. */
  photos?: DocumentStore;
  /** Proxies to trust for the visitor's IP. Defaults to TRUST_PROXY. */
  trustProxyHops?: number;
  /** Sends Web Push messages. Defaults to web-push with the VAPID keys; null turns alerts off. Tests pass a fake. */
  pushSender?: PushSender | null;
  /** Recipe ideas. Tests pass a fake; null switches them off. Default: Claude when ANTHROPIC_API_KEY is set. */
  recipeModel?: RecipeModel | null;
  /** Daily limits for recipe ideas (default from the environment). */
  recipeLimits?: { perDay: number; perDayTotal: number };
  /** The VAPID public key the app subscribes with. Defaults to VAPID_PUBLIC_KEY. */
  pushPublicKey?: string | null;
};

function defaultMailer(): Mailer {
  return env.email.provider === 'acs'
    ? AzureMailer.fromConnectionString(env.email.connectionString, env.email.sender)
    : new LogMailer();
}

function defaultPhotos(): DocumentStore {
  return env.documents.provider === 'azure'
    ? AzureDocumentStore.fromAccountUrl(env.documents.accountUrl, env.documents.photosContainer)
    : new MemoryDocumentStore();
}

function defaultDocuments(): DocumentStore {
  return env.documents.provider === 'azure'
    ? AzureDocumentStore.fromAccountUrl(env.documents.accountUrl, env.documents.container)
    : new MemoryDocumentStore();
}

export function createApp(repos: Repositories, options: AppOptions = {}): Express {
  const app = express();

  app.disable('x-powered-by');
  // Behind Azure's front end, req.ip must be the visitor, not the proxy:
  // the per-IP sign-in limits depend on it (see env.trustProxyHops).
  const hops = options.trustProxyHops ?? env.trustProxyHops;
  if (hops > 0) app.set('trust proxy', hops);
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

  // Photos reach /media/upload as data URIs, so that one route takes up to
  // 6 MB. Everything else takes 100 KB: a sign-up or a profile is a few
  // hundred bytes, and every extra megabyte a route will parse is a
  // megabyte an attacker can make the server chew on (body-parser and zod
  // have both had denial-of-service bugs that scale with body size).
  // The first parser that runs wins, so the media one is mounted first.
  app.use('/v1/media', express.json({ limit: '6mb' }));
  app.use('/v1/verification/document', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, store: repos.kind, env: env.nodeEnv });
  });

  const mailer = options.mailer ?? defaultMailer();
  const now = options.clock ?? (() => new Date());
  const verification = { repos, documents: options.documents ?? defaultDocuments(), mailer, now };

  const v1 = express.Router();
  v1.use(
    '/auth',
    authRoutes(repos, {
      attemptLimit: options.authRateLimit,
      emailLimit: options.emailRateLimit,
      mailer,
      now,
      adminEmails: options.adminEmails ?? env.adminEmails,
    })
  );
  v1.use('/verification', verificationRoutes(repos, verification));
  const push = {
    repos,
    now,
    sender: options.pushSender !== undefined ? options.pushSender : env.push ? webPushSender(env.push) : null,
  };
  const pushPublicKey = options.pushPublicKey !== undefined ? options.pushPublicKey : (env.push?.publicKey ?? null);
  // After a listing is saved and answered: alert nearby devices. A failure
  // here is logged and never reaches the business that posted.
  const onPosted = (listing: Listing) => {
    notifyNearby(push, listing).catch((err: unknown) => console.error('[push] nearby alerts failed', err));
  };
  const onOrderEvent = (event: OrderEvent) => {
    notifyOrder(push, event).catch((err: unknown) => console.error('[push] order notification failed', err));
  };
  v1.use('/listings', listingRoutes(repos, { repos, now, onPosted, onOrderEvent }));
  v1.use('/push', pushRoutes(repos, { ...push, publicKey: pushPublicKey }));
  v1.use('/claims', claimRoutes(repos, { repos, now, onOrderEvent }));
  v1.use('/impact', impactRoutes(repos, { now }));
  v1.use('/business', businessProfileRoutes(repos, { now }));
  v1.use('/businesses', businessDirectoryRoutes(repos, { now }));
  // Before /media: photos are served without sign-in (an <img> sends no token).
  v1.use('/media', photoRoutes(repos, options.photos ?? defaultPhotos(), now));
  v1.use('/admin', adminRoutes(repos, verification));
  v1.use('/account', accountRoutes(repos, { repos, documents: verification.documents, now }, { attemptLimit: options.authRateLimit }));
  v1.use('/inventory', inventoryRoutes(repos));
  v1.use('/ai', aiRoutes(repos));
  const recipeModel =
    options.recipeModel !== undefined
      ? options.recipeModel
      : env.recipes.provider === 'gemini'
        ? geminiRecipes({ apiKey: env.recipes.apiKey, model: env.recipes.model })
        : env.recipes.provider === 'anthropic'
          ? claudeRecipes({ apiKey: env.recipes.apiKey, model: env.recipes.model })
          : null;
  const recipeLimits = options.recipeLimits ?? { perDay: env.recipes.perDay, perDayTotal: env.recipes.perDayTotal };
  v1.use('/recipes', recipeRoutes(repos, { repos, now, model: recipeModel, ...recipeLimits }));
  v1.use('/media', mediaRoutes(repos));

  app.use('/v1', v1);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
