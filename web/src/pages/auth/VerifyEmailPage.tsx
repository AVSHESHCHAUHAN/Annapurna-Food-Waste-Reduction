import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, normaliseCode, validateCode, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { authApi } from '../../services/api/auth';
import { homeFor } from '../../components/BottomNav';
import { MARKET_ENABLED } from '../../services/api/market';
import { AuthCard, stateValue } from './AuthCard';

/** The server sends at most one code a minute per account. */
const RESEND_SECONDS = 60;

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { signedIn } = useAuth();
  const knownEmail = stateValue(location.state, 'email');
  const fromLogIn = stateValue(location.state, 'reason') === 'login';

  const [email, setEmail] = useState(knownEmail ?? '');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  // Arriving from sign-up or log-in, a code has just been sent.
  const [wait, setWait] = useState(knownEmail ? RESEND_SECONDS : 0);
  const [resent, setResent] = useState(false);
  const submit = useSubmit();
  const resend = useSubmit();
  const errorText = useErrorText();
  const fieldText = useFieldText();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const confirm = (e: FormEvent) => {
    e.preventDefault();
    const found = validateCode({ email, code });
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(found, ['email', 'code']);
      return;
    }
    void submit.run(async () => {
      const session = await authApi.verifyEmail(email.trim().toLowerCase(), normaliseCode(code));
      signedIn(session);
      navigate(homeFor(session.user.accountType, MARKET_ENABLED), { replace: true });
    });
  };

  const sendAgain = () => {
    const found = validateCode({ email, code: '000000' });
    setErrors(found);
    if (found.email) {
      focusFirst(found, ['email']);
      return;
    }
    setResent(false);
    void resend.run(async () => {
      await authApi.resendCode(email.trim().toLowerCase());
      setResent(true);
      setWait(RESEND_SECONDS);
    });
  };

  const intro = knownEmail
    ? t(fromLogIn ? 'auth.verify.fromLogIn' : 'auth.verify.body', { email: knownEmail })
    : t('auth.verify.bodyNoEmail');

  return (
    <AuthCard title={t('auth.verify.title')} intro={intro}>
      <form noValidate onSubmit={confirm} className="grid gap-5">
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
        {submit.error && <FormAlert>{errorText(submit.error)}</FormAlert>}
        <button type="submit" disabled={submit.busy} className={buttonClass.primary}>
          {submit.busy ? t('auth.busy') : t('auth.verify.submit')}
        </button>

        {resend.error && <FormAlert>{errorText(resend.error)}</FormAlert>}
        {resent && !resend.error && <FormAlert tone="info">{t('auth.verify.resent')}</FormAlert>}
        <button type="button" onClick={sendAgain} disabled={resend.busy || wait > 0} className={buttonClass.secondary}>
          {wait > 0 ? t('auth.verify.resendIn', { seconds: wait }) : t('auth.verify.resend')}
        </button>
      </form>
    </AuthCard>
  );
}
