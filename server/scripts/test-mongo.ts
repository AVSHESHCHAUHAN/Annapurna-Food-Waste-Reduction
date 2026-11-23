import { spawnSync } from 'node:child_process';
import { env } from '../src/config/env.js';

/**
 * Runs the repository and account tests against the real database in MONGODB_URI
 * (database "resqfood_test", never the app's own). A script rather than
 * `ANNAPURNA_TEST_STORE=mongo node ...` so it works the same on Windows.
 *
 * Run: npm run test:mongo
 */
if (!env.mongodbUri) {
  console.error('\nMONGODB_URI is not set in .env — test:mongo needs a real database.\n');
  process.exit(1);
}
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', 'tests/repositories.test.ts', 'tests/accounts.test.ts'], {
  stdio: 'inherit',
  env: { ...process.env, ANNAPURNA_TEST_STORE: 'mongo' },
});
process.exit(result.status ?? 1);
