import type { ReactNode } from 'react';
import { Page } from '../../components/Page';

/**
 * The frame for sign-in and other forms: one column on a phone; on wider
 * screens the form sits in a centred card.
 */
export function AuthCard({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <Page width="narrow">
      <div className="sm:mt-4 sm:rounded-card sm:border sm:border-border sm:bg-card sm:p-8 sm:shadow-sm">
        <h1 className="text-h1 font-extrabold">{title}</h1>
        {intro && <p className="mt-2 text-text-2">{intro}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </Page>
  );
}

export const linkClass = 'font-semibold text-primary-ink underline underline-offset-4';
/** A stand-alone link (not inside a sentence): tall enough to tap. */
export const tapLinkClass = `${linkClass} inline-flex min-h-touch items-center`;

/** Where an earlier screen said to go back to, if it is one of ours. */
export function stateValue(state: unknown, key: string): string | undefined {
  const value = (state as Record<string, unknown> | null)?.[key];
  return typeof value === 'string' ? value : undefined;
}
