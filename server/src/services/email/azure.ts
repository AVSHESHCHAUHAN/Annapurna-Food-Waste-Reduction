import { EmailClient } from '@azure/communication-email';
import type { EmailMessage, Mailer } from './index.js';

/**
 * Sends through Azure Communication Services Email
 * (@azure/communication-email 1.1.0: `new EmailClient(connectionString)`,
 * `beginSend(message)` → a poller whose `pollUntilDone()` gives
 * `{ status, error? }`).
 *
 * `send` returns once Azure has accepted the message. Whether it was then
 * delivered is checked in the background: the person is waiting on the
 * "check your email" screen, not on a mail server. A failure is logged in
 * full (with the address partly hidden) and never shown to anyone.
 */

/** The slice of EmailClient this uses, so tests can pass a fake. */
export type EmailSender = {
  beginSend(message: {
    senderAddress: string;
    content: { subject: string; plainText: string };
    recipients: { to: { address: string }[] };
  }): Promise<{ pollUntilDone(): Promise<{ status: string; error?: { code?: string; message?: string } }> }>;
};

type Log = Pick<Console, 'error'>;

/** "meena@example.com" → "m****@example.com": enough to find it, not to read it. */
export function maskAddress(address: string): string {
  const at = address.lastIndexOf('@');
  if (at < 1) return '****';
  return `${address[0]}****${address.slice(at)}`;
}

export class AzureMailer implements Mailer {
  readonly kind = 'acs' as const;

  constructor(
    private readonly client: EmailSender,
    private readonly senderAddress: string,
    private readonly log: Log = console
  ) {}

  static fromConnectionString(connectionString: string, senderAddress: string): AzureMailer {
    return new AzureMailer(new EmailClient(connectionString), senderAddress);
  }

  async send(message: EmailMessage): Promise<void> {
    const poller = await this.client.beginSend({
      senderAddress: this.senderAddress,
      content: { subject: message.subject, plainText: message.text },
      recipients: { to: [{ address: message.to }] },
    });

    void poller.pollUntilDone().then(
      (result) => {
        if (result.status !== 'Succeeded') {
          this.log.error('[email] not delivered', {
            to: maskAddress(message.to),
            status: result.status,
            code: result.error?.code,
          });
        }
      },
      (err: unknown) => {
        this.log.error('[email] delivery check failed', { to: maskAddress(message.to), err });
      }
    );
  }
}
