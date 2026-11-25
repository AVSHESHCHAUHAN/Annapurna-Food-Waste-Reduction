import { describe, expect, it } from 'vitest';
import { normaliseCode, validateCode, validateLogIn, validateReset, validateSignUp } from './validate';

const good = { accountType: 'buyer' as const, name: 'Meena', businessName: '', email: 'meena@example.com', phone: '', password: 'longenough' };

describe('sign-up rules match the server', () => {
  it('accepts a complete buyer', () => {
    expect(validateSignUp(good)).toEqual({});
  });
  it('names need 2 to 100 characters, spaces not counted', () => {
    expect(validateSignUp({ ...good, name: ' M ' }).name).toBe('nameShort');
    expect(validateSignUp({ ...good, name: 'x'.repeat(101) }).name).toBe('nameLong');
  });
  it('a business needs a business name; others do not', () => {
    expect(validateSignUp({ ...good, accountType: 'business' }).businessName).toBe('businessNameMissing');
    expect(validateSignUp({ ...good, accountType: 'ngo' }).businessName).toBeUndefined();
    expect(validateSignUp({ ...good, accountType: 'business', businessName: 'Sharma Dhaba' })).toEqual({});
  });
  it('passwords need 8 to 200 characters', () => {
    expect(validateSignUp({ ...good, password: '1234567' }).password).toBe('passwordShort');
    expect(validateSignUp({ ...good, password: 'x'.repeat(201) }).password).toBe('passwordLong');
  });
  it('phone is optional, but must look like a phone number when given', () => {
    expect(validateSignUp({ ...good, phone: '+91 98765 43210' })).toEqual({});
    expect(validateSignUp({ ...good, phone: '12345' }).phone).toBe('phoneInvalid');
  });
  it('rejects addresses without an @ and a dot', () => {
    expect(validateSignUp({ ...good, email: 'meena.example.com' }).email).toBe('emailInvalid');
    expect(validateSignUp({ ...good, email: 'meena@example' }).email).toBe('emailInvalid');
  });
});

describe('log-in, code and reset rules', () => {
  it('log-in needs an email and any password', () => {
    expect(validateLogIn({ email: 'a@b.co', password: '' }).password).toBe('passwordMissing');
    expect(validateLogIn({ email: 'a@b.co', password: 'x' })).toEqual({});
  });
  it('codes are 6 digits; spaces from copy-paste are ignored', () => {
    expect(normaliseCode(' 123 456 ')).toBe('123456');
    expect(validateCode({ email: 'a@b.co', code: '123 456' })).toEqual({});
    expect(validateCode({ email: 'a@b.co', code: '12345' }).code).toBe('codeInvalid');
    expect(validateCode({ email: 'a@b.co', code: '12345a' }).code).toBe('codeInvalid');
  });
  it('a reset needs a code and a valid new password', () => {
    expect(validateReset({ email: 'a@b.co', code: '123456', password: 'short' }).password).toBe('passwordShort');
  });
});

describe('fixing a field clears its error', () => {
  it('removes only that field, and keeps the same object when nothing changes', async () => {
    const { clearField } = await import('./validate');
    const errors = { email: 'emailInvalid' as const, password: 'passwordShort' as const };
    expect(clearField('email')(errors)).toEqual({ password: 'passwordShort' });
    expect(clearField('name')(errors)).toBe(errors);
  });
});

describe('verification rules match the server', () => {
  it('a business needs 14 digits (spaces fine) and a PDF/JPG/PNG up to 3 MB', async () => {
    const { validateVerification } = await import('./validate');
    const pdf = { type: 'application/pdf', size: 200_000 };
    expect(validateVerification({ accountType: 'business', number: '1234 5678 9012 34', file: pdf })).toEqual({});
    expect(validateVerification({ accountType: 'business', number: '123', file: pdf }).fssaiNumber).toBe('fssaiInvalid');
    expect(validateVerification({ accountType: 'business', number: '12345678901234', file: null }).document).toBe('documentMissing');
    expect(validateVerification({ accountType: 'business', number: '12345678901234', file: { type: 'application/zip', size: 10 } }).document).toBe('documentType');
    expect(validateVerification({ accountType: 'business', number: '12345678901234', file: { type: 'image/png', size: 3 * 1024 * 1024 + 1 } }).document).toBe('documentTooLarge');
  });

  it('an NGO needs a Darpan ID like DL/2017/0123456 (any case)', async () => {
    const { validateVerification, normaliseDarpan } = await import('./validate');
    const jpg = { type: 'image/jpeg', size: 10 };
    expect(validateVerification({ accountType: 'ngo', number: 'dl/2017/0123456', file: jpg })).toEqual({});
    expect(normaliseDarpan(' dl/2017/0123456 ')).toBe('DL/2017/0123456');
    expect(validateVerification({ accountType: 'ngo', number: '12345678901234', file: jpg }).registrationId).toBe('darpanInvalid');
  });

  it('a rejection needs a real reason', async () => {
    const { validateReason } = await import('./validate');
    expect(validateReason('  no ').reason).toBe('reasonShort');
    expect(validateReason('The licence photo is blurred.')).toEqual({});
  });
});

describe('NGOs without a Darpan ID', () => {
  it('use the registration number from the certificate', async () => {
    const { validateVerification, normaliseRegistration } = await import('./validate');
    const pdf = { type: 'application/pdf', size: 10 };
    expect(validateVerification({ accountType: 'ngo', registrationKind: 'trust', number: 'iv-123 / 2015', file: pdf })).toEqual({});
    expect(normaliseRegistration('  iv-123   / 2015 ')).toBe('IV-123 / 2015');
    expect(validateVerification({ accountType: 'ngo', registrationKind: 'society', number: '#', file: pdf }).registrationId).toBe('registrationInvalid');
    expect(validateVerification({ accountType: 'ngo', registrationKind: 'darpan', number: 'IV-123/2015', file: pdf }).registrationId).toBe('darpanInvalid');
  });
});
