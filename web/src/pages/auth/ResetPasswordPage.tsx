import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, normaliseCode, validateReset, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { authApi } from '../../services/api/auth';
import { homeFor } from '../../components/BottomNav';
import { MARKET_ENABLED } from '../../services/api/market';
import { AuthCard, stateValue } from './AuthCard';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { signedIn } = useAuth();
  const knownEmail = stateValue(location.state, 'email');
  const [email, setEmail] = useState(knownEmail ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();
  const fieldText = useFieldText();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateReset({ email, code, password });
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(found, ['email', 'code', 'password']);
      return;
    }
    void run(async () => {
      const session = await authApi.resetPassword(email.trim().toLowerCase(), normaliseCode(code), password);
      signedIn(session);
      navigate(homeFor(session.user.accountType, MARKET_ENABLED), { replace: true });
    });
  };

  return (
    <AuthCard title={t('auth.reset.title')} intro={knownEmail ? t('auth.reset.body', { email: knownEmail }) : t('auth.verify.bodyNoEmail')}>
      <form noValidate onSubmit={submit} className="grid gap-5">
        {!knownEmail && (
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
        )}
        <Field
          id="code"
          label={t('auth.fields.code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={9}
          className="text-h2 tracking-[0.3em]"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setErrors(clearField('code'));
          }}
          error={fieldText(errors, 'code')}
        />
        <Field
          id="password"
          label={t('auth.fields.newPassword')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          hint={t('auth.fields.passwordHint')}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrors(clearField('password'));
          }}
          error={fieldText(errors, 'password')}
        />
        <label className="flex min-h-touch items-center gap-3">
          <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} className="size-5 accent-primary" />
          {t('auth.fields.showPassword')}
        </label>
        {error && <FormAlert>{errorText(error)}</FormAlert>}
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? t('auth.busy') : t('auth.reset.submit')}
        </button>
      </form>
    </AuthCard>
  );
}
