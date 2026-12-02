import 'dotenv/config';
import { vapidPairMatches } from '../services/push/vapid.js';
import { DEFAULT_PER_DAY, DEFAULT_PER_DAY_TOTAL } from './recipes.js';

/**
 * Server configuration.
 *
 * Everything secret lives here and nowhere near the app bundle. The rule the
 * client README states from the other side: anything named `EXPO_PUBLIC_*`
 * ships inside the APK and is readable by anyone who installs it, so the
 * database URI, the AI key and the SMS key can only ever live on this side.
 *
 * Missing secrets fail at boot rather than at 2am on the first request that
 * happens to need one. The one exception is MONGODB_URI: without it the
 * server runs on an in-memory store so `npm run dev` works before anyone has
 * signed up for Atlas — it says so loudly, and refuses to do that in
 * production.
 */

const isProduction = process.env.NODE_ENV === 'production';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Copy .env.example to .env and fill it in — the server will not start without it.`
    );
  }
  return value;
}

function optional(name: string, fallback = ''): string {
  return process.env[name]?.trim() || fallback;
}

/** Which model answers recipe questions, or null when no key is set (feature off). */
export function recipeConfig() {
  const gemini = optional('GEMINI_API_KEY');
  const anthropic = optional('ANTHROPIC_API_KEY');
  const wanted = optional('RECIPE_PROVIDER');
  if (wanted && wanted !== 'gemini' && wanted !== 'anthropic') throw new Error("RECIPE_PROVIDER must be 'gemini' or 'anthropic'.");
  const provider: 'gemini' | 'anthropic' | null =
    wanted === 'anthropic' && anthropic ? 'anthropic' : wanted === 'gemini' && gemini ? 'gemini' : gemini ? 'gemini' : anthropic ? 'anthropic' : null;
  return {
    provider,
    apiKey: provider === 'gemini' ? gemini : provider === 'anthropic' ? anthropic : '',
    model: optional('RECIPE_MODEL', provider === 'anthropic' ? 'claude-opus-5-5' : 'gemini-3.8-flash'),
    perDay: positiveInt('RECIPES_PER_DAY', DEFAULT_PER_DAY),
    perDayTotal: positiveInt('RECIPES_PER_DAY_TOTAL', DEFAULT_PER_DAY_TOTAL),
  };
}

/** A whole number above zero, or the fallback when unset. A typo stops the server rather than silently lifting a limit. */
function positiveInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a whole number above 0.`);
  return value;
}

/** Development databases: `resqfood` holds the old demo data, including
 *  demo accounts whose password is published in the README. */
export const DEVELOPMENT_DATABASES = ['resqfood', 'resqfood_test'];

/**
 * The database inside the cluster. Azure's connection string carries no
 * database name, so it is set here. Production must name one, and never a
 * development one: on the live server anyone could sign in as a demo account.
 * Production uses "annapurna" (decided 2026-11-23), which starts empty.
 */
function databaseName(): string {
  if (!isProduction) return optional('MONGODB_DB', 'resqfood');
  const name = required('MONGODB_DB');
  if (DEVELOPMENT_DATABASES.includes(name)) {
    throw new Error(
      `MONGODB_DB "${name}" is a development database (demo accounts with a published password). ` +
        'Production uses its own database, "annapurna".'
    );
  }
  return name;
}

export type DocumentsConfig = { provider: 'memory' } | { provider: 'azure'; accountUrl: string; container: string; photosContainer: string };

/**
 * Where verification documents are kept (services/documents).
 *  - `azure`: a private Blob container. DOCUMENTS_ACCOUNT_URL is the storage
 *    account's address; the server signs in with its managed identity, so
 *    there is no key to set. The only option production accepts.
 *  - `memory`: development only; gone on restart.
 */
function documentsConfig(): DocumentsConfig {
  const provider = optional('DOCUMENTS_PROVIDER', isProduction ? '' : 'memory');
  if (provider === 'azure') {
    const accountUrl = required('DOCUMENTS_ACCOUNT_URL').replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net$/.test(accountUrl)) {
      throw new Error(`DOCUMENTS_ACCOUNT_URL "${accountUrl}" must look like https://<account>.blob.core.windows.net`);
    }
    const container = optional('DOCUMENTS_CONTAINER', 'verification-docs');
    if (!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,62}$/.test(container)) {
      throw new Error(`DOCUMENTS_CONTAINER "${container}" is not a valid container name.`);
    }
    const photosContainer = optional('PHOTOS_CONTAINER', 'listing-photos');
    if (!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){2,62}$/.test(photosContainer)) {
      throw new Error(`PHOTOS_CONTAINER "${photosContainer}" is not a valid container name.`);
    }
    return { provider, accountUrl, container, photosContainer };
  }
  if (provider === 'memory' && !isProduction) return { provider };
  throw new Error(
    isProduction
      ? 'DOCUMENTS_PROVIDER must be "azure" in production (verification documents are kept in private Azure storage).'
      : `DOCUMENTS_PROVIDER "${provider}" is not known. Use "memory" (development) or "azure".`
  );
}

function list(value: string): string[] {
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function proxyHops(): number {
  const raw = optional('TRUST_PROXY', '0');
  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 0 || hops > 3) throw new Error(`TRUST_PROXY "${raw}" must be 0, 1, 2 or 3.`);
  return hops;
}

export type EmailConfig =
  | { provider: 'log' }
  | { provider: 'acs'; connectionString: string; sender: string };

/**
 * How emails are sent.
 *  - `acs`: Azure Communication Services Email. Needs ACS_CONNECTION_STRING
 *    (secret: from the Communication Services resource, Keys) and
 *    EMAIL_SENDER (e.g. DoNotReply@annapurna.my.id, a MailFrom address on
 *    the verified domain). The only provider production accepts.
 *  - `log`: prints codes to the server log. Development only — anyone
 *    reading production logs could sign in as anyone.
 */
function emailConfig(): EmailConfig {
  const provider = optional('EMAIL_PROVIDER', isProduction ? '' : 'log');
  if (provider === 'acs') {
    const sender = required('EMAIL_SENDER');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(sender)) throw new Error(`EMAIL_SENDER "${sender}" is not an email address.`);
    return { provider, connectionString: required('ACS_CONNECTION_STRING'), sender };
  }
  if (provider === 'log' && !isProduction) return { provider };
  throw new Error(
    isProduction
      ? 'EMAIL_PROVIDER must be "acs" in production ("log" would print sign-in codes to the logs).'
      : `EMAIL_PROVIDER "${provider}" is not known. Use "log" (development) or "acs".`
  );
}

/**
 * A development-only signing key.
 *
 * Deliberately not a constant anyone could look up: a hard-coded fallback
 * secret in a public repo means every deployment that forgot to set one
 * shares a key that forges any user's session. This changes on every boot,
 * which logs everyone out on restart — annoying in development, which is the
 * point, and impossible in production, which refuses to start without a real
 * one.
 */
function devOnlyJwtSecret(): string {
  if (isProduction) return required('JWT_SECRET');
  const generated = `dev-only-${Math.random().toString(36).slice(2)}${Date.now()}`;
  console.warn(
    '[env] JWT_SECRET is not set. Using a throwaway key that changes on every restart.\n' +
      '      Sessions will not survive a reload. Set JWT_SECRET in .env to stop that.'
  );
  return generated;
}

/**
 * Web Push (VAPID) keys, from `npx web-push generate-vapid-keys`. Without
 * them the server runs with nearby-food alerts off. The private key is a
 * secret: App Service settings only, never in the repository or the app.
 */
function pushConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = optional('VAPID_PUBLIC_KEY');
  const privateKey = optional('VAPID_PRIVATE_KEY');
  const subject = optional('VAPID_SUBJECT', 'https://app.annapurna.my.id');
  if (!publicKey && !privateKey) return null;
  if (!/^[A-Za-z0-9_-]{87}$/.test(publicKey) || !/^[A-Za-z0-9_-]{43}$/.test(privateKey)) {
    throw new Error('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be the pair printed by `npx web-push generate-vapid-keys`.');
  }
  if (!/^(mailto:|https:\/\/)/.test(subject)) throw new Error('VAPID_SUBJECT must start with mailto: or https://');
  if (!vapidPairMatches(publicKey, privateKey)) {
    // Not one pair: every push service would refuse every message, silently.
    // The server still starts (the app must not go down), with alerts off and saying so.
    console.error('[push] VAPID_PUBLIC_KEY does not belong to VAPID_PRIVATE_KEY: alerts are OFF. Set both from ONE run of `npx web-push generate-vapid-keys`.');
    return null;
  }
  return { publicKey, privateKey, subject };
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(optional('PORT', '4000')),

  /** Empty means "run on the in-memory store", which production forbids. */
  mongodbUri: isProduction ? required('MONGODB_URI') : optional('MONGODB_URI'),
  /** See databaseName(): "resqfood" in development, "annapurna" in production. */
  mongodbDb: databaseName(),

  jwtSecret: process.env.JWT_SECRET?.trim() || devOnlyJwtSecret(),

  /**
   * Browser origins allowed to call the API with credentials (the sign-in
   * cookie). Comma-separated, exact matches. Required in production: an
   * empty list there would let any website use a signed-in visitor's cookie.
   * In development an empty list allows only this machine (localhost).
   */
  corsOrigins: list(isProduction ? required('CORS_ORIGINS') : optional('CORS_ORIGINS')),

  email: emailConfig(),

  documents: documentsConfig(),

  /** Made admins at every start (services/admin.ts applyAdminEmails). */
  adminEmails: list(optional('ADMIN_EMAILS')).map((e) => e.toLowerCase()),
  /** Nearby-food alerts (Web Push); null when the keys are not set. */
  push: pushConfig(),

  /**
   * How many proxies in front of the server to trust for the visitor's IP
   * (X-Forwarded-For). Azure App Service puts exactly one in front, so 1
   * there; 0 (trust nobody) anywhere else. Too high and anyone can forge an
   * IP to dodge the sign-in limits; 0 behind Azure and every visitor looks
   * like Azure's front end, so one person's wrong passwords lock out all.
   */
  trustProxyHops: proxyHops(),

  /** Verifies Google ID tokens server-side. The app only ever holds the client ID. */
  googleClientIds: optional('GOOGLE_CLIENT_IDS')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),

  /** SMS gateway for phone OTP. MSG91 is considerably cheaper for Indian numbers. */
  smsApiKey: optional('SMS_API_KEY'),
  // Placeholder until the DLT sender name is registered (docs/PLAN.md §6).
  smsSenderId: optional('SMS_SENDER_ID', 'RESQFD'),

  /** The model provider. This key must never reach the client. */
  aiProvider: optional('AI_PROVIDER', 'anthropic'),
  aiApiKey: optional('AI_API_KEY'),

  /**
   * The recipe helper. Off until a key is set in the App Service settings:
   * GEMINI_API_KEY (Google Gemini) or ANTHROPIC_API_KEY (Claude). Keys are
   * never in git, never in the app, never logged. With both set,
   * RECIPE_PROVIDER picks ('gemini' or 'anthropic'; default Gemini).
   * RECIPE_MODEL overrides the provider's default model; the limits are per
   * Indian calendar day.
   */
  recipes: recipeConfig(),
} as const;

export function describeStartup(): string {
  const store = env.mongodbUri ? `MongoDB (database "${env.mongodbDb}")` : 'in-memory (nothing is saved)';
  return [
    `env      ${env.nodeEnv}`,
    `store    ${store}`,
    `auth     ${process.env.JWT_SECRET ? 'JWT_SECRET set' : 'throwaway dev key'}`,
    `email    ${env.email.provider === 'acs' ? `Azure, sending as ${env.email.sender}` : 'log — codes are printed here, nothing is sent'}`,
    `docs     ${env.documents.provider === 'azure' ? `Azure, ${env.documents.accountUrl}/${env.documents.container}` : 'memory — documents are lost on restart'}`,
    `origins  ${env.corsOrigins.length ? env.corsOrigins.join(', ') : 'localhost only (development)'}`,
    `proxies  ${env.trustProxyHops ? `trusting ${env.trustProxyHops} in front for visitor IPs` : 'none trusted (direct)'}`,
    `google   ${env.googleClientIds.length ? `${env.googleClientIds.length} client id(s)` : 'not configured'}`,
    `sms      ${env.smsApiKey ? 'configured' : 'not configured — OTP codes go to the console'}`,
    `ai       ${env.aiApiKey ? env.aiProvider : 'not configured'}`,
    `recipes  ${env.recipes.provider ? `${env.recipes.provider} ${env.recipes.model}, ${env.recipes.perDay}/person/day, ${env.recipes.perDayTotal}/day in all` : 'off (no GEMINI_API_KEY or ANTHROPIC_API_KEY)'}`,
    `push     ${env.push ? 'on (VAPID keys set)' : 'off — no VAPID keys, so no food alerts'}`,
  ].join('\n         ');
}
