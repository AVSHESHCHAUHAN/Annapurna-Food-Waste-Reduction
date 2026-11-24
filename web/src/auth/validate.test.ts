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
