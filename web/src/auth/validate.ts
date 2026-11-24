import type { AccountType } from '../services/api/types';

/**
 * The server's rules (server/src/routes/auth.ts), checked before sending so
 * mistakes show at once, in the person's language. The server checks again.
 */
export type FieldName = 'name' | 'businessName' | 'email' | 'phone' | 'password' | 'code';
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
  | 'codeInvalid';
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
