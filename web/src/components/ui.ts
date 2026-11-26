/**
 * Shared class lists, so every button looks and sizes the same.
 * Heights come from the `touch` spacing token (48 px).
 */
const base =
  'inline-flex min-h-touch items-center justify-center gap-2 rounded-control px-5 font-bold transition duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50';

export const buttonClass = {
  primary: `${base} bg-primary text-on-primary shadow-card hover:opacity-90`,
  // The border is the measured 3:1 "strong" line, so the button reads as one in every theme.
  secondary: `${base} border border-border-strong bg-card text-text hover:bg-muted`,
};

export const iconButtonClass =
  'inline-flex size-11 items-center justify-center rounded-control border border-border bg-card font-bold text-text transition hover:bg-muted active:scale-[0.97]';
