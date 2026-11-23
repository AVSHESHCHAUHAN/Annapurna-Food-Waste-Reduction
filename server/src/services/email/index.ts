import type { Language } from '../../types/index.js';
import { TEMPLATES, type EmailKind } from './templates.js';

export type EmailMessage = { to: string; subject: string; text: string };

/** Anything that can deliver an email. The real one (Azure Communication
 *  Services) arrives in phase 1 step 1.3; until then nothing leaves the server. */
export interface Mailer {
  readonly kind: 'memory' | 'log';
  send(message: EmailMessage): Promise<void>;
}

/** Keeps every message in a list. Tests read the codes from here. */
export class MemoryMailer implements Mailer {
  readonly kind = 'memory' as const;
  readonly sent: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.sent.push({ ...message });
  }

  /** The newest message to this address, or undefined. */
  latestTo(address: string): EmailMessage | undefined {
    const to = address.trim().toLowerCase();
    return [...this.sent].reverse().find((m) => m.to === to);
  }
}

/**
 * Development only: prints the email, code included, to the server log so
 * sign-up can be tried without an email service. `env.ts` refuses to start
 * production with this.
 */
export class LogMailer implements Mailer {
  readonly kind = 'log' as const;

  async send(message: EmailMessage): Promise<void> {
    console.log(`\n[email to ${message.to}] ${message.subject}\n${message.text}\n`);
  }
}

/** Builds the message for one kind of email in the account's language. */
export function composeEmail(kind: EmailKind, to: string, language: Language, code = ''): EmailMessage {
  const template = TEMPLATES[language][kind];
  return { to: to.trim().toLowerCase(), subject: template.subject, text: template.text(code) };
}
