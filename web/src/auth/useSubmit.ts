import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthError } from '../services/api/types';
import type { FieldError, FieldErrors } from './validate';


/** busy / error for one form, with every failure turned into an AuthError. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      if (!(err instanceof AuthError)) console.error(err); // a bug: log it, show a generic message
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, setError, run };
}

/** The translated sentence for a failed request. */
export function useErrorText() {
  const { t } = useTranslation();
  return (err: AuthError | null): string | null => {
    if (!err) return null;
    switch (err.code) {
      case 'network':
        return t('auth.errors.network');
      case 'tooMany':
        return t('auth.errors.tooMany');
      case 'wrongPassword':
        return t('auth.errors.wrongPassword');
      case 'codeInvalid':
        return t('auth.errors.codeRejected');
      case 'invalid':
        return t('auth.errors.invalid');
      default:
        return t('auth.errors.server');
    }
  };
}

/** The translated sentence for a field that failed the form rules. */
export function useFieldText() {
  const { t } = useTranslation();
  return (errors: FieldErrors, field: keyof FieldErrors): string | undefined => {
    const key: FieldError | undefined = errors[field];
    return key ? t(`auth.errors.${key}`) : undefined;
  };
}

/** Puts the cursor in the first field that needs fixing. */
export function focusFirst(errors: FieldErrors, order: (keyof FieldErrors)[]): void {
  const first = order.find((f) => errors[f]);
  if (first) document.getElementById(first)?.focus();
}
