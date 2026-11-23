import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, validateEmailOnly, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { authApi } from '../../services/api/auth';
import { AuthCard, stateValue } from './AuthCard';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(stateValue(location.state, 'email') ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();
  const fieldText = useFieldText();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateEmailOnly(email);
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(found, ['email']);
      return;
    }
    const address = email.trim().toLowerCase();
    void run(async () => {
      // The answer is the same whether or not the address has an account.
      await authApi.forgotPassword(address);
      navigate('/reset', { state: { email: address } });
    });
  };

  return (
    <AuthCard title={t('auth.forgot.title')} intro={t('auth.forgot.body')}>
      <form noValidate onSubmit={submit} className="grid gap-5">
        <Field
          id="email"
          label={t('auth.fields.email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setErrors(clearField('email'));
          }}
          error={fieldText(errors, 'email')}
        />
        {error && <FormAlert>{errorText(error)}</FormAlert>}
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? t('auth.busy') : t('auth.forgot.submit')}
        </button>
      </form>
    </AuthCard>
  );
}
