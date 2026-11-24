import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { focusFirst, useErrorText, useFieldText, useSubmit } from '../../auth/useSubmit';
import { clearField, normaliseDarpan, normaliseFssai, validateVerification, type FieldErrors } from '../../auth/validate';
import { Field, FormAlert } from '../../components/Field';
import { buttonClass } from '../../components/ui';
import { AuthError } from '../../services/api/types';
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
  document_type: { field: 'document', error: 'documentType' },
  document_too_large: { field: 'document', error: 'documentTooLarge' },
  document_missing: { field: 'document', error: 'documentMissing' },
  document_unreadable: { field: 'document', error: 'documentType' },
};

export function GetVerifiedPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { status, user, updateUser } = useAuth();
  const [number, setNumber] = useState('');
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
    const found = validateVerification({ accountType: user.accountType, number, file });
    setErrors(found);
    if (Object.keys(found).length || !file) {
      focusFirst(found, [numberField, 'document']);
      return;
    }
    void run(async () => {
      try {
        const { key } = await verificationApi.uploadDocument(await readAsDataUrl(file));
        const updated = await verificationApi.submit(
          business ? { fssaiNumber: normaliseFssai(number), documentKey: key } : { registrationId: normaliseDarpan(number), documentKey: key }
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
        <Field
          id={numberField}
          label={business ? t('verification.fssaiLabel') : t('verification.darpanLabel')}
          hint={business ? undefined : t('verification.darpanHint')}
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
          <label htmlFor="document" className="font-semibold">
            {business ? t('verification.documentLabelBusiness') : t('verification.documentLabelNgo')}
          </label>
          <input
            id="document"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            aria-invalid={errors.document ? true : undefined}
            aria-describedby={errors.document ? 'document-hint document-error' : 'document-hint'}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setErrors(clearField('document'));
            }}
            className="min-h-touch w-full rounded-control border-2 border-border-strong bg-card p-2 text-text file:mr-3 file:min-h-touch file:rounded-control file:border-0 file:bg-primary-soft file:px-4 file:font-semibold file:text-primary-ink aria-[invalid=true]:border-danger"
          />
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
