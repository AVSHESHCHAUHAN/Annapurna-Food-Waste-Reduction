import type { AccountType } from '../services/api/types';

/**
 * The server's rules (server/src/routes/auth.ts), checked before sending so
 * mistakes show at once, in the person's language. The server checks again.
 */
export type FieldName = 'name' | 'businessName' | 'email' | 'phone' | 'password' | 'code' | 'fssaiNumber' | 'registrationId' | 'document' | 'reason';
export type FieldError =
  | 'nameShort'
  | 'nameLong'
  | 'businessNameMissing'
  | 'businessNameLong'
  | 'emailInvalid'
  | 'phoneInvalid'
  | 'passwordShort'
  | 'passwordLong'
  | 'passwordMissing'
  | 'codeInvalid'
  | 'fssaiInvalid'
  | 'darpanInvalid'
  | 'registrationInvalid'
  | 'documentMissing'
  | 'documentType'
  | 'documentTooLarge'
  | 'reasonShort';
export type FieldErrors = Partial<Record<FieldName, FieldError>>;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** For onChange: once a field is edited, its old error goes away. */
export const clearField =
  (field: FieldName) =>
  (prev: FieldErrors): FieldErrors => {
    if (!prev[field]) return prev;
    const next = { ...prev };
    delete next[field];
    return next;
  };

export const normaliseCode = (code: string) => code.replace(/\s+/g, '');

function email(value: string): FieldError | undefined {
  return EMAIL.test(value.trim()) ? undefined : 'emailInvalid';
}

function newPassword(value: string): FieldError | undefined {
  if (value.length < 8) return 'passwordShort';
  if (value.length > 200) return 'passwordLong';
  return undefined;
}

function code(value: string): FieldError | undefined {
  return /^\d{6}$/.test(normaliseCode(value)) ? undefined : 'codeInvalid';
}

function clean(errors: Record<string, FieldError | undefined>): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors;
}

export function validateSignUp(input: {
  accountType: AccountType;
  name: string;
  businessName: string;
  email: string;
  phone: string;
  password: string;
}): FieldErrors {
  const name = input.name.trim();
  const business = input.businessName.trim();
  const phone = input.phone.trim();
  return clean({
    name: name.length < 2 ? 'nameShort' : name.length > 100 ? 'nameLong' : undefined,
    businessName:
      input.accountType === 'business' && !business
        ? 'businessNameMissing'
        : business.length > 120
          ? 'businessNameLong'
          : undefined,
    email: email(input.email),
    // Optional. Indian mobiles are 10 digits; +91 and spaces are fine.
    phone: phone && !/^\+?[\d\s-]{10,20}$/.test(phone) ? 'phoneInvalid' : undefined,
    password: newPassword(input.password),
  });
}

export function validateLogIn(input: { email: string; password: string }): FieldErrors {
  return clean({ email: email(input.email), password: input.password ? undefined : 'passwordMissing' });
}

export function validateEmailOnly(value: string): FieldErrors {
  return clean({ email: email(value) });
}

export function validateCode(input: { email: string; code: string }): FieldErrors {
  return clean({ email: email(input.email), code: code(input.code) });
}

export function validateReset(input: { email: string; code: string; password: string }): FieldErrors {
  return clean({ email: email(input.email), code: code(input.code), password: newPassword(input.password) });
}

/** The same limits as the server (services/verification.ts). */
export const MAX_DOCUMENT_BYTES = 3 * 1024 * 1024;
export const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

/** "1234 5678 9012 34" -> "12345678901234"; "dl/2017/0123456" -> "DL/2017/0123456". */
export const normaliseFssai = (value: string) => value.replace(/\s+/g, '');
export const normaliseDarpan = (value: string) => value.replace(/\s+/g, '').toUpperCase();
/** A trust/society/Section 8 number keeps its inner spaces, in capitals. */
export const normaliseRegistration = (value: string) => value.trim().replace(/\s+/g, ' ').toUpperCase();

export function validateVerification(input: {
  accountType: AccountType;
  /** NGOs only: 'darpan', or how it is registered without a Darpan ID. */
  registrationKind?: 'darpan' | 'trust' | 'society' | 'section8';
  number: string;
  file: { type: string; size: number } | null;
}): FieldErrors {
  const numberField: FieldName = input.accountType === 'business' ? 'fssaiNumber' : 'registrationId';
  const darpan = (input.registrationKind ?? 'darpan') === 'darpan';
  const numberOk =
    input.accountType === 'business'
      ? /^\d{14}$/.test(normaliseFssai(input.number))
      : darpan
        ? /^[A-Z]{2}\/\d{4}\/\d{7}$/.test(normaliseDarpan(input.number))
        : /^[A-Z0-9][A-Z0-9 ./-]{2,59}$/.test(normaliseRegistration(input.number));
  const numberError: FieldError = input.accountType === 'business' ? 'fssaiInvalid' : darpan ? 'darpanInvalid' : 'registrationInvalid';
  let document: FieldError | undefined;
  if (!input.file) document = 'documentMissing';
  else if (!(DOCUMENT_TYPES as readonly string[]).includes(input.file.type)) document = 'documentType';
  else if (input.file.size > MAX_DOCUMENT_BYTES) document = 'documentTooLarge';
  return clean({
    [numberField]: numberOk ? undefined : numberError,
    document,
  });
}

export function validateReason(reason: string): FieldErrors {
  return clean({ reason: reason.trim().length < 5 ? 'reasonShort' : undefined });
}
