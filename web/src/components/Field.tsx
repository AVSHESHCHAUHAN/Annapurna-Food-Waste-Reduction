import { useState, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { EyeIcon, EyeOffIcon } from './icons';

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
        className={`min-h-touch w-full rounded-control border border-border-strong bg-card px-3.5 text-text transition placeholder:text-text-2 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-[invalid=true]:border-danger ${className ?? ''}`}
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

const inputClass =
  'min-h-touch w-full rounded-control border border-border-strong bg-card px-3.5 text-text transition placeholder:text-text-2 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-[invalid=true]:border-danger';

/** A password with an eye button to show or hide it (one tap, read out as a toggle). */
export function PasswordField({ id, label, hint, error, ...input }: Omit<Props, 'type'>) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="relative">
        <input id={id} type={shown ? 'text' : 'password'} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} className={`${inputClass} pr-14`} />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          aria-label={shown ? t('auth.fields.hidePassword') : t('auth.fields.showPassword')}
          className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-control text-text-2 hover:text-text focus-visible:outline-2 focus-visible:outline-primary"
        >
          {shown ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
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

/**
 * The emailed code as six boxes. Underneath is ONE ordinary input (the boxes
 * only draw its digits), so pasting, the phone's code autofill and screen
 * readers work as with any text field.
 */
export function CodeField({ id, label, value, onChange, error, length = 6 }: { id: string; label: string; value: string; onChange: (value: string) => void; error?: string; length?: number }) {
  const [focused, setFocused] = useState(false);
  const digits = value.replace(/\D/g, '').slice(0, length);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={length + 3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="absolute inset-0 z-10 size-full cursor-text opacity-0"
        />
        <div aria-hidden="true" className="grid grid-cols-6 gap-2">
          {Array.from({ length }, (_, i) => {
            const active = focused && i === Math.min(digits.length, length - 1);
            return (
              <span
                key={i}
                className={`flex h-14 items-center justify-center rounded-control border-2 bg-card text-h2 font-extrabold ${
                  error ? 'border-danger' : active ? 'border-primary ring-4 ring-primary-soft' : 'border-border-strong'
                }`}
              >
                {digits[i] ?? ''}
              </span>
            );
          })}
        </div>
      </div>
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
