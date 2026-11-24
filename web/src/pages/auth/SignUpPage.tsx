import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, validateSignUp, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { authApi } from '../../services/api/auth';
import type { AccountType } from '../../services/api/types';
import { AuthCard, linkClass } from './AuthCard';

const TYPES: AccountType[] = ['buyer', 'business', 'ngo'];
type Form = { accountType: AccountType; name: string; businessName: string; email: string; phone: string; password: string };

export function SignUpPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { status } = useAuth();
  const [form, setForm] = useState<Form>({ accountType: 'buyer', name: '', businessName: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const { busy, error, run } = useSubmit();
  const errorText = useErrorText();
  const fieldText = useFieldText();

  if (status === 'signedIn') return <Navigate to="/account" replace />;

  const update = (key: Exclude<keyof Form, 'accountType'>) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors(clearField(key));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateSignUp(form);
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirst(found, ['name', 'businessName', 'email', 'phone', 'password']);
      return;
    }
    const email = form.email.trim().toLowerCase();
    void run(async () => {
      await authApi.signUp({
        accountType: form.accountType,
        name: form.name.trim(),
        businessName: form.accountType === 'buyer' ? undefined : form.businessName.trim() || undefined,
        email,
        phone: form.phone.trim() || undefined,
        password: form.password,
        language: i18n.resolvedLanguage === 'hi' ? 'hi' : 'en',
      });
      navigate('/verify', { state: { email } });
    });
  };

  return (
    <AuthCard title={t('auth.signUp.title')}>
      <form noValidate onSubmit={submit} className="grid gap-5">
        <fieldset className="grid gap-3">
          <legend className="mb-3 font-semibold">{t('auth.signUp.typeLabel')}</legend>
          {TYPES.map((type) => (
            <label
              key={type}
              className="flex min-h-touch cursor-pointer items-start gap-4 rounded-card border-2 border-border bg-card p-4 has-[:checked]:border-primary"
            >
              <input
                type="radio"
                name="accountType"
                value={type}
                checked={form.accountType === type}
                onChange={() => {
                  setForm((f) => ({ ...f, accountType: type }));
                  setErrors(clearField('businessName'));
                }}
                className="mt-1 size-5 shrink-0 accent-primary"
              />
              <span>
                <span className="block text-title font-bold">{t(`auth.signUp.types.${type}.title`)}</span>
                <span className="block text-caption text-text-2">{t(`auth.signUp.types.${type}.body`)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <Field id="name" label={t('auth.fields.name')} autoComplete="name" value={form.name} onChange={update('name')} error={fieldText(errors, 'name')} />
        {form.accountType !== 'buyer' && (
          <Field
            id="businessName"
            label={form.accountType === 'business' ? t('auth.fields.businessName') : t('auth.fields.ngoName')}
            autoComplete="organization"
            value={form.businessName}
            onChange={update('businessName')}
            error={fieldText(errors, 'businessName')}
          />
        )}
        <Field
          id="email"
          label={t('auth.fields.email')}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={form.email}
          onChange={update('email')}
          error={fieldText(errors, 'email')}
        />
        <Field
          id="phone"
          label={t('auth.fields.phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          hint={t('auth.fields.phoneHint')}
          value={form.phone}
          onChange={update('phone')}
          error={fieldText(errors, 'phone')}
        />
        <Field
          id="password"
          label={t('auth.fields.password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          hint={t('auth.fields.passwordHint')}
          value={form.password}
          onChange={update('password')}
          error={fieldText(errors, 'password')}
        />
        <label className="flex min-h-touch items-center gap-3">
          <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} className="size-5 accent-primary" />
          {t('auth.fields.showPassword')}
        </label>

        {error && <FormAlert>{errorText(error)}</FormAlert>}
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? t('auth.busy') : t('auth.signUp.submit')}
        </button>
        <p className="text-center">
          {t('auth.signUp.haveAccount')}{' '}
          <Link to="/login" className={linkClass}>
            {t('auth.signUp.logIn')}
          </Link>
        </p>
      </form>
    </AuthCard>
  );
}
