import { spawnSync } from 'node:child_process';

/**
 * Starts src/config/env.ts in a fresh process with exactly these settings
 * and prints what it decided, so tests can check the startup rules
 * (which settings production refuses) without starting a server.
 */
export function startWith(vars: Record<string, string>) {
  const base = {
    // Empty values count as "not set", and stop a developer's own .env
    // from filling them in behind the test's back.
    NODE_ENV: 'development',
    MONGODB_URI: '',
    MONGODB_DB: '',
    JWT_SECRET: '',
    CORS_ORIGINS: '',
    EMAIL_PROVIDER: '',
    EMAIL_SENDER: '',
    ACS_CONNECTION_STRING: '',
    TRUST_PROXY: '',
    DOCUMENTS_PROVIDER: '',
    DOCUMENTS_ACCOUNT_URL: '',
    DOCUMENTS_CONTAINER: '',
  };
  return spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '-e',
      "import('./src/config/env.ts').then((m) => console.log('EMAIL=' + JSON.stringify(m.env.email) + '\\nDB=' + m.env.mongodbDb + '\\nBANNER=' + m.describeStartup()))",
    ],
    { encoding: 'utf8', env: { ...process.env, ...base, ...vars }, timeout: 60_000 }
  );
}

/** A complete, valid production setup. Tests remove or change one thing. */
export const PRODUCTION = {
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb://example.invalid/x',
  MONGODB_DB: 'annapurna',
  JWT_SECRET: 'x'.repeat(48),
  CORS_ORIGINS: 'https://app.annapurna.my.id',
  EMAIL_PROVIDER: 'acs',
  EMAIL_SENDER: 'DoNotReply@annapurna.my.id',
  ACS_CONNECTION_STRING: 'endpoint=https://annapurna-comms.example/;accesskey=TOP-SECRET-KEY',
  DOCUMENTS_PROVIDER: 'azure',
  DOCUMENTS_ACCOUNT_URL: 'https://annapurnadocs.blob.core.windows.net',
};
