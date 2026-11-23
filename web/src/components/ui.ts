/**
 * Shared class lists, so every button looks and sizes the same.
 * Heights come from the `touch` spacing token (48 px).
 */
const base =
  'inline-flex min-h-touch items-center justify-center gap-2 rounded-control px-5 font-semibold transition-opacity active:opacity-80 disabled:opacity-50';

export const buttonClass = {
  primary: `${base} bg-primary text-on-primary`,
  secondary: `${base} border-2 border-border-strong bg-card text-text`,
};

export const iconButtonClass =
  'inline-flex size-11 items-center justify-center rounded-control border border-border bg-card font-bold text-text active:opacity-80';
