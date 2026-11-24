import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, normaliseDarpan, normaliseFssai, normaliseRegistration, validateVerification, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { AuthError, type RegistrationKind } from '../../services/api/types';
import { verificationApi } from '../../services/api/verification';
import { AuthCard } from './AuthCard';

/** The file as a data URI, which is how the server takes documents. */
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new AuthError('invalid', 'document', 'document_unreadable'));
    reader.readAsDataURL(file);
  });
}

/** Server codes that belong to one field, shown under that field. */
const FIELD_FOR_CODE: Record<string, { field: 'fssaiNumber' | 'registrationId' | 'document'; error: FieldErrors[keyof FieldErrors] }> = {
  fssai_invalid: { field: 'fssaiNumber', error: 'fssaiInvalid' },
  darpan_invalid: { field: 'registrationId', error: 'darpanInvalid' },
  registration_invalid: { field: 'registrationId', error: 'registrationInvalid' },
  document_type: { field: 'document', error: 'documentType' },
  document_too_large: { field: 'document', error: 'documentTooLarge' },
  document_missing: { field: 'document', error: 'documentMissing' },
  document_unreadable: { field: 'document', error: 'documentType' },
};

const KINDS: RegistrationKind[] = ['darpan', 'trust', 'society', 'section8'];

export function GetVerifiedPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { status, user, updateUser } = useAuth();
  const [number, setNumber] = useState('');
  const [kind, setKind] = useState<RegistrationKind>('darpan');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { busy, error, setError, run } = useSubmit();
  const errorText = useErrorText();
  const fieldText = useFieldText();

  if (status === 'loading') {
    return (
      <AuthCard title={t('verification.title')}>
        <p role="status" className="text-text-2">
          {t('auth.account.loading')}
        </p>
      </AuthCard>
    );
  }
  if (status !== 'signedIn' || !user) return <Navigate to="/login" replace />;
  // Only an unverified or rejected business or NGO has anything to send.
  if (user.accountType === 'buyer' || user.verificationStatus === 'pending' || user.verificationStatus === 'verified') {
    return <Navigate to="/account" replace />;
  }

  const business = user.accountType === 'business';
  const numberField = business ? 'fssaiNumber' : 'registrationId';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validateVerification({ accountType: user.accountType, registrationKind: kind, number, file });
    setErrors(found);
    if (Object.keys(found).length || !file) {
      focusFirst(found, [numberField, 'document']);
      return;
    }
    void run(async () => {
      try {
        const { key } = await verificationApi.uploadDocument(await readAsDataUrl(file));
        const updated = await verificationApi.submit(
          business
            ? { fssaiNumber: normaliseFssai(number), documentKey: key }
            : {
                registrationKind: kind,
                registrationId: kind === 'darpan' ? normaliseDarpan(number) : normaliseRegistration(number),
                documentKey: key,
              }
        );
        updateUser(updated);
        navigate('/account', { replace: true });
      } catch (err) {
        // A problem with one field is shown under that field.
        const mapped = err instanceof AuthError && err.serverCode ? FIELD_FOR_CODE[err.serverCode] : undefined;
        if (mapped) {
          setErrors({ [mapped.field]: mapped.error });
          setError(null);
          return;
        }
        throw err;
      }
    });
  };

  const alreadyPending = error?.serverCode === 'already_pending';

  return (
    <AuthCard title={t('verification.title')} intro={business ? t('verification.introBusiness') : t('verification.introNgo')}>
      <form noValidate onSubmit={submit} className="grid gap-5">
        {user.verificationStatus === 'rejected' && user.verificationNote && (
          <FormAlert>{t('auth.account.reason', { reason: user.verificationNote })}</FormAlert>
        )}
        {!business && (
          <fieldset className="grid gap-3">
            <legend className="mb-3 font-semibold">{t('verification.kindLabel')}</legend>
            {KINDS.map((k) => (
              <label
                key={k}
                className="flex min-h-touch cursor-pointer items-center gap-4 rounded-card border-2 border-border bg-card p-3 has-[:checked]:border-primary"
              >
                <input
                  type="radio"
                  name="registrationKind"
                  value={k}
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                    setErrors(clearField('registrationId'));
                  }}
                  className="size-5 shrink-0 accent-primary"
                />
                <span className="font-semibold">{t(`verification.kinds.${k}`)}</span>
              </label>
            ))}
            {kind !== 'darpan' && <FormAlert tone="info">{t('verification.noDarpanNote')}</FormAlert>}
          </fieldset>
        )}
        <Field
          id={numberField}
          label={business ? t('verification.fssaiLabel') : kind === 'darpan' ? t('verification.darpanLabel') : t('verification.registrationLabel')}
          hint={business || kind !== 'darpan' ? undefined : t('verification.darpanHint')}
          inputMode={business ? 'numeric' : 'text'}
          autoCapitalize={business ? undefined : 'characters'}
          spellCheck={false}
          value={number}
          onChange={(e) => {
            setNumber(e.target.value);
            setErrors(clearField(numberField));
          }}
          error={fieldText(errors, numberField)}
        />

        <div className="grid gap-1">
          <span id="document-label" className="font-semibold">
            {business ? t('verification.documentLabelBusiness') : t('verification.documentLabelNgo')}
          </span>
          {/* The browser's own file button speaks the browser's language, not
              the person's (rule 13), so it is hidden and replaced by ours. */}
          <input
            id="document"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            aria-labelledby="document-label"
            aria-invalid={errors.document ? true : undefined}
            aria-describedby={errors.document ? 'document-name document-hint document-error' : 'document-name document-hint'}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setErrors(clearField('document'));
            }}
            className="peer sr-only"
          />
          <label
            htmlFor="document"
            className={`flex min-h-touch cursor-pointer items-center gap-3 rounded-control border-2 bg-card p-2 text-text peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${errors.document ? 'border-danger' : 'border-border-strong'}`}
          >
            <span className="inline-flex min-h-11 shrink-0 items-center rounded-control bg-primary-soft px-4 font-semibold text-primary-ink">
              {t('verification.chooseFile')}
            </span>
            <span id="document-name" className="min-w-0 truncate text-text-2">
              {file ? file.name : t('verification.noFile')}
            </span>
          </label>
          <p id="document-hint" className="text-caption text-text-2">
            {t('verification.documentHint')}
          </p>
          {errors.document && (
            <p id="document-error" className="text-caption font-semibold text-danger">
              {fieldText(errors, 'document')}
            </p>
          )}
        </div>

        {alreadyPending ? (
          <FormAlert tone="info">{t('verification.alreadyPending')}</FormAlert>
        ) : (
          error && <FormAlert>{errorText(error)}</FormAlert>
        )}
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? t('auth.busy') : t('verification.submit')}
        </button>
      </form>
    </AuthCard>
  );
}
