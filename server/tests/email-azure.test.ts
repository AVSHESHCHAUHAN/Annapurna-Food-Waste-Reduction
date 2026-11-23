import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { AzureMailer, maskAddress, type EmailSender } from '../src/services/email/azure.js';

/**
 * The Azure sender against a fake client (the real one needs the secret
 * connection string, which never comes near tests), and the startup rules
 * for which sender may run where.
 */

type Sent = Parameters<EmailSender['beginSend']>[0];

function fakeClient(outcome: { status: string; error?: { code?: string } } | Error, acceptError?: Error) {
  const sent: Sent[] = [];
  let resolveDone: () => void = () => {};
  const done = new Promise<void>((r) => (resolveDone = r));
  const client: EmailSender = {
    async beginSend(message) {
      if (acceptError) throw acceptError;
      sent.push(message);
      return {
        async pollUntilDone() {
          setImmediate(resolveDone);
          if (outcome instanceof Error) throw outcome;
          return outcome;
        },
      };
    },
  };
  return { client, sent, done };
}

function fakeLog() {
  const errors: unknown[][] = [];
  return { errors, log: { error: (...args: unknown[]) => errors.push(args) } };
}

describe('AzureMailer', () => {
  test('sends the subject and text to the one recipient, from our sender address', async () => {
    const { client, sent } = fakeClient({ status: 'Succeeded' });
    const mailer = new AzureMailer(client, 'DoNotReply@annapurna.my.id', fakeLog().log);
    await mailer.send({ to: 'meena@example.com', subject: 'Your code', text: 'It is 123456' });

    assert.deepEqual(sent, [
      {
        senderAddress: 'DoNotReply@annapurna.my.id',
        content: { subject: 'Your code', plainText: 'It is 123456' },
        recipients: { to: [{ address: 'meena@example.com' }] },
      },
    ]);
  });

  test('a failed delivery is logged with the address hidden, and never thrown at the person', async () => {
    const { client, done } = fakeClient({ status: 'Failed', error: { code: 'EmailDroppedAllRecipientsSuppressed' } });
    const { errors, log } = fakeLog();
    await new AzureMailer(client, 'DoNotReply@annapurna.my.id', log).send({ to: 'meena@example.com', subject: 's', text: 't' });
    await done;
    await new Promise((r) => setImmediate(r));

    assert.equal(errors.length, 1);
    const logged = JSON.stringify(errors[0]);
    assert.match(logged, /m\*\*\*\*@example\.com/);
    assert.doesNotMatch(logged, /meena@/);
    assert.match(logged, /EmailDroppedAllRecipientsSuppressed/);
  });

  test('if Azure refuses the message outright, send fails (the route answers with a generic error)', async () => {
    const { client } = fakeClient({ status: 'Succeeded' }, new Error('401 Unauthorized'));
    await assert.rejects(
      new AzureMailer(client, 'DoNotReply@annapurna.my.id', fakeLog().log).send({ to: 'a@b.co', subject: 's', text: 't' }),
      /401/
    );
  });

  test('masks addresses for logs', () => {
    assert.equal(maskAddress('meena@example.com'), 'm****@example.com');
    assert.equal(maskAddress('nonsense'), '****');
  });
});

/** Starts env.ts in a fresh process with exactly these settings. */
function startWith(vars: Record<string, string>) {
  const base = {
    // Empty values count as "not set", and stop a developer's own .env
    // from filling them in behind the test's back.
    NODE_ENV: 'development',
    MONGODB_URI: '',
    JWT_SECRET: '',
    CORS_ORIGINS: '',
    EMAIL_PROVIDER: '',
    EMAIL_SENDER: '',
    ACS_CONNECTION_STRING: '',
  };
  return spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '-e',
      "import('./src/config/env.ts').then((m) => console.log('EMAIL=' + JSON.stringify(m.env.email) + '\\nBANNER=' + m.describeStartup()))",
    ],
    { encoding: 'utf8', env: { ...process.env, ...base, ...vars }, timeout: 60_000 }
  );
}

const PRODUCTION = {
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb://example.invalid/x',
  JWT_SECRET: 'x'.repeat(48),
  CORS_ORIGINS: 'https://app.annapurna.my.id',
};
const SECRET = 'endpoint=https://annapurna-comms.example/;accesskey=TOP-SECRET-KEY';

describe('which email sender may run where', () => {
  test('development defaults to printing codes in the log', () => {
    const result = startWith({});
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /EMAIL=\{"provider":"log"\}/);
  });

  test('production refuses the log sender, and refuses running without one', () => {
    for (const provider of ['log', '']) {
      const result = startWith({ ...PRODUCTION, EMAIL_PROVIDER: provider });
      assert.notEqual(result.status, 0, `started with EMAIL_PROVIDER="${provider}"`);
      assert.match(result.stderr, /EMAIL_PROVIDER must be "acs" in production/);
    }
  });

  test('Azure needs its connection string and a real sender address', () => {
    const missing = startWith({ ...PRODUCTION, EMAIL_PROVIDER: 'acs', EMAIL_SENDER: 'DoNotReply@annapurna.my.id' });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /ACS_CONNECTION_STRING is not set/);

    const badSender = startWith({ ...PRODUCTION, EMAIL_PROVIDER: 'acs', EMAIL_SENDER: 'DoNotReply', ACS_CONNECTION_STRING: SECRET });
    assert.notEqual(badSender.status, 0);
    assert.match(badSender.stderr, /is not an email address/);
  });

  test('a correct production setup starts, and the startup summary never prints the secret', () => {
    const result = startWith({
      ...PRODUCTION,
      EMAIL_PROVIDER: 'acs',
      EMAIL_SENDER: 'DoNotReply@annapurna.my.id',
      ACS_CONNECTION_STRING: SECRET,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Azure, sending as DoNotReply@annapurna\.my\.id/);
    const banner = result.stdout.split('BANNER=')[1] ?? '';
    assert.doesNotMatch(banner, /TOP-SECRET-KEY/);
  });
});
