import type { ReactNode } from 'react';

/** The frame every account screen shares: one column, readable on a phone. */
export function AuthCard({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 pt-6 pb-24">
      <h1 className="text-h1 font-extrabold">{title}</h1>
      {intro && <p className="mt-2 text-text-2">{intro}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export const linkClass = 'font-semibold text-primary-ink underline underline-offset-4';

/** Where an earlier screen said to go back to, if it is one of ours. */
export function stateValue(state: unknown, key: string): string | undefined {
  const value = (state as Record<string, unknown> | null)?.[key];
  return typeof value === 'string' ? value : undefined;
}
