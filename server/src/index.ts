import { createApp } from './app.js';
import { describeStartup, env } from './config/env.js';
import { createMemoryRepositories } from './db/memory/index.js';
import { connectMongo, createMongoRepositories, disconnectMongo, ensureIndexes } from './db/mongo/index.js';
import type { Repositories } from './db/repositories.js';
import { applyAdminEmails } from './services/admin.js';

async function main() {
  let repos: Repositories;

  if (env.mongodbUri) {
    await connectMongo();
    await ensureIndexes();
    repos = createMongoRepositories();
  } else {
    // Only reachable outside production — `config/env.ts` makes MONGODB_URI
    // required there, because a server that forgets everything on restart is
    // worse than one that refuses to start.
    console.warn(
      '\n[store] MONGODB_URI is not set. Running on an in-memory store.\n' +
        '        Everything is lost when this process stops. Fine for a first look,\n' +
        '        useless for anything else — put your database URI in .env.\n'
    );
    repos = createMemoryRepositories();
  }

  if (env.adminEmails.length) await applyAdminEmails(repos, env.adminEmails);

  const app = createApp(repos);

  const server = app.listen(env.port, () => {
    console.log(
      `\nAnnapurna API on http://localhost:${env.port}\n` +
        `         ${describeStartup()}\n\n` +
        `         Point the app at this with:\n` +
        `         EXPO_PUBLIC_API_BASE_URL=http://<your-computer-ip>:${env.port}\n` +
        `         EXPO_PUBLIC_DEMO_MODE=false\n\n` +
        `         Not localhost — a phone's localhost is the phone.\n`
    );
  });

  /**
   * Finish in-flight requests before exiting.
   *
   * Without this a deploy can cut a request off mid-write, which for a claim
   * means the listing quantity is decremented and the claim never recorded.
   */
  const shutdown = async (signal: string) => {
    console.log(`\n[${signal}] shutting down…`);
    server.close(async () => {
      if (env.mongodbUri) await disconnectMongo();
      process.exit(0);
    });
    // If something holds the server open, do not hang forever.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('\nFailed to start:\n', err instanceof Error ? err.message : err, '\n');
  process.exit(1);
});
