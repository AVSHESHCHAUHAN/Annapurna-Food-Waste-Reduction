import { env } from '../src/config/env.js';
import { connectMongo, createMongoRepositories, disconnectMongo } from '../src/db/mongo/index.js';
import { setAdminByEmail } from '../src/services/admin.js';

/**
 * Grants or removes admin rights on the real database.
 *
 *   npm run admin:grant -- someone@example.com
 *   npm run admin:grant -- someone@example.com --revoke
 *
 * The account must already exist with a verified email. Takes effect on the
 * person's next request — the account is re-read on every one.
 */
const args = process.argv.slice(2);
const revoke = args.includes('--revoke');
const email = args.find((a) => !a.startsWith('--'));

if (!email) {
  console.error('\nUsage: npm run admin:grant -- someone@example.com [--revoke]\n');
  process.exit(1);
}
if (!env.mongodbUri) {
  console.error('\nMONGODB_URI is not set in .env — admin:grant changes the real database.\n');
  process.exit(1);
}

const MESSAGES = {
  granted: `${email} is now an admin.`,
  revoked: `${email} is no longer an admin.`,
  unchanged: `Nothing to do: ${email} ${revoke ? 'is not' : 'is already'} an admin.`,
  not_found: `No account with the email ${email}.`,
  unverified: `${email} has not verified their email yet. Ask them to finish sign-up first.`,
} as const;

// The server package is CommonJS, so no top-level await: tsx would refuse to
// run the file at all (tests/scripts.test.ts runs it to make sure).
async function main(target: string) {
  await connectMongo();
  try {
    const result = await setAdminByEmail(createMongoRepositories(), target, !revoke);
    console.log(`\n${MESSAGES[result]}\n`);
    process.exitCode = result === 'granted' || result === 'revoked' || result === 'unchanged' ? 0 : 1;
  } finally {
    await disconnectMongo();
  }
}

main(email).catch((err: unknown) => {
  console.error('\nadmin:grant failed:', err instanceof Error ? err.message : err, '\n');
  process.exitCode = 1;
});
