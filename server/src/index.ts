import { createApp } from './app.js';
import { describeStartup, env } from './config/env.js';
import { createMemoryRepositories } from './db/memory/index.js';
import { connectMongo, createMongoRepositories, disconnectMongo, ensureIndexes } from './db/mongo/index.js';
import type { Repositories } from './db/repositories.js';
import { applyAdminEmails } from './services/admin.js';
import { AzureDocumentStore } from './services/documents/azure.js';
import { sweepExpiredClaims } from './services/market.js';
import { notifyOrder, webPushSender } from './services/push/index.js';

/** How often no-shows are released: within a minute of the pickup deadline. */
const SWEEP_EVERY_MS = 60_000;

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

  // Say plainly in the log if a storage container is missing or out of reach
  // (uploads would otherwise fail with only a generic error). Not awaited:
  // never delays or stops the start.
  if (env.documents.provider === 'azure') {
    const { accountUrl, container, photosContainer } = env.documents;
    for (const name of [container, photosContainer]) {
      void AzureDocumentStore.check(accountUrl, name).then((state) => {
        if (state === 'ok') console.log(`[storage] container "${name}" ok`);
        else console.error(`[storage] container "${name}" is ${state}: uploads to it will fail. Create it (private) and give the app's managed identity "Storage Blob Data Contributor".`);
      });
    }
  }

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
  // Order notifications from the sweeper (expired, reminders), same as the routes send.
  const push = { repos, now: () => new Date(), sender: env.push ? webPushSender(env.push) : null };
  const onOrderEvent = (event: Parameters<typeof notifyOrder>[1]) => {
    notifyOrder(push, event).catch((err: unknown) => console.error('[push] order notification failed', err));
  };

  // No-shows: reservations past their pickup time give their food back.
  // One sweep at a time; a failure is logged and the next minute tries again.
  let sweeping = false;
  const sweeper = setInterval(() => {
    if (sweeping) return;
    sweeping = true;
    sweepExpiredClaims({ repos, now: () => new Date(), onOrderEvent })
      .then((n) => n && console.log(`[sweeper] released ${n} expired reservation(s)`))
      .catch((err: unknown) => console.error('[sweeper] failed', err))
      .finally(() => {
        sweeping = false;
      });
  }, SWEEP_EVERY_MS);
  sweeper.unref();

  const shutdown = async (signal: string) => {
    clearInterval(sweeper);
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
