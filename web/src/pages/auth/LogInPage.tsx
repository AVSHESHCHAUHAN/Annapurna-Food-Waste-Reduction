import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, validateLogIn, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { authApi } from '../../services/api/auth';
import { AuthError } from '../../services/api/types';
import { homeFor } from '../../components/BottomNav';
import { MARKET_ENABLED } from '../../services/api/market';
import { AuthCard, linkClass, tapLinkClass } from './AuthCard';

export function LogInPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { status, signedIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();
  const fieldText = useFieldText();

  if (status === 'signedIn') return <Navigate to="/account" replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateLogIn({ email, password });
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(found, ['email', 'password']);
      return;
    }
    const address = email.trim().toLowerCase();
    void run(async () => {
      try {
        const session = await authApi.logIn(address, password);
        signedIn(session);
        navigate(homeFor(session.user.accountType, MARKET_ENABLED), { replace: true });
      } catch (err) {
        // Right password, email not confirmed yet: the server has sent a code.
        if (err instanceof AuthError && err.code === 'emailUnverified') {
          navigate('/verify', { state: { email: address, reason: 'login' } });
          return;
        }
        throw err;
      }
    });
  };

  return (
    <AuthCard title={t('auth.logIn.title')}>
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
        <Field
          id="password"
          label={t('auth.fields.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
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
          {busy ? t('auth.busy') : t('auth.logIn.submit')}
        </button>
        <p className="text-center">
          <Link to="/forgot" state={{ email: email.trim() }} className={tapLinkClass}>
            {t('auth.logIn.forgot')}
          </Link>
        </p>
        <p className="text-center">
          {t('auth.logIn.noAccount')}{' '}
          <Link to="/signup" className={linkClass}>
            {t('auth.logIn.signUp')}
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
