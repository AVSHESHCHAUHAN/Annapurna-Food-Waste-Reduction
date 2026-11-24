import type { InputHTMLAttributes } from 'react';

type Props = { id: string; label: string; hint?: string; error?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>;

/** A labelled input. The hint and the error are read out with the field. */
export function Field({ id, label, hint, error, className, ...input }: Props) {
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...input}
        className={`min-h-touch w-full rounded-control border-2 border-border-strong bg-card px-3 text-text focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-[invalid=true]:border-danger ${className ?? ''}`}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-caption text-text-2">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-caption font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A message for the whole form: an error, or a quiet confirmation. */
export function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'info'; children: React.ReactNode }) {
  return tone === 'error' ? (
    <p role="alert" className="rounded-control border-2 border-danger bg-card p-3 font-semibold text-danger">
      {children}
    </p>
  ) : (
    <p role="status" className="rounded-control bg-primary-soft p-3 font-semibold text-primary-ink">
      {children}
    </p>
  );
}
