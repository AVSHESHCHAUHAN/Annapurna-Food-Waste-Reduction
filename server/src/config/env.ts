import 'dotenv/config';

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

function list(value: string): string[] {
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * How emails are sent. Only `log` exists until phase 1 step 1.3 adds Azure
 * Communication Services. `log` prints codes to the server log, so it can
 * never run in production: anyone reading the logs could sign in as anyone.
 */
function emailProvider(): 'log' {
  const value = optional('EMAIL_PROVIDER', 'log');
  if (value !== 'log') throw new Error(`EMAIL_PROVIDER "${value}" is not supported yet. Use "log" in development.`);
  if (isProduction) {
    throw new Error(
      'EMAIL_PROVIDER=log prints sign-in codes to the log and is refused in production. ' +
        'A real email service arrives in phase 1 step 1.3.'
    );
  }
  return value;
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

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(optional('PORT', '4000')),

  /** Empty means "run on the in-memory store", which production forbids. */
  mongodbUri: isProduction ? required('MONGODB_URI') : optional('MONGODB_URI'),
  /** Azure's connection string carries no database name, so it is set here. */
  // Still "resqfood": the existing data lives there. Renamed together with a
  // fresh import when the new data model lands (phase 2), never silently.
  mongodbDb: optional('MONGODB_DB', 'resqfood'),

  jwtSecret: process.env.JWT_SECRET?.trim() || devOnlyJwtSecret(),

  /**
   * Browser origins allowed to call the API with credentials (the sign-in
   * cookie). Comma-separated, exact matches. Required in production: an
   * empty list there would let any website use a signed-in visitor's cookie.
   * In development an empty list allows only this machine (localhost).
   */
  corsOrigins: list(isProduction ? required('CORS_ORIGINS') : optional('CORS_ORIGINS')),

  emailProvider: emailProvider(),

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
} as const;

export function describeStartup(): string {
  const store = env.mongodbUri ? `MongoDB (database "${env.mongodbDb}")` : 'in-memory (nothing is saved)';
  return [
    `env      ${env.nodeEnv}`,
    `store    ${store}`,
    `auth     ${process.env.JWT_SECRET ? 'JWT_SECRET set' : 'throwaway dev key'}`,
    `email    ${env.emailProvider === 'log' ? 'log — codes are printed here, nothing is sent' : env.emailProvider}`,
    `origins  ${env.corsOrigins.length ? env.corsOrigins.join(', ') : 'localhost only (development)'}`,
    `google   ${env.googleClientIds.length ? `${env.googleClientIds.length} client id(s)` : 'not configured'}`,
    `sms      ${env.smsApiKey ? 'configured' : 'not configured — OTP codes go to the console'}`,
    `ai       ${env.aiApiKey ? env.aiProvider : 'not configured'}`,
  ].join('\n         ');
}
