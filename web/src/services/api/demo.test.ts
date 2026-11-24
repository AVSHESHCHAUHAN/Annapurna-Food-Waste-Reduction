import { describe, expect, it } from 'vitest';
import { createDemoAuthApi, DEMO_CODE } from './demo';

const input = { name: 'Meena', email: 'Meena@Example.com', password: 'longenough', accountType: 'buyer' as const, language: 'hi' as const };

describe('test mode follows the server rules', () => {
  it('sign up, confirm with the code, signed in', async () => {
    const api = createDemoAuthApi(0);
    await api.signUp(input);
    await expect(api.logIn('meena@example.com', 'longenough')).rejects.toMatchObject({ code: 'emailUnverified' });
    await expect(api.verifyEmail('meena@example.com', '000000')).rejects.toMatchObject({ code: 'codeInvalid' });
    const session = await api.verifyEmail('meena@example.com', DEMO_CODE);
    expect(session.user.email).toBe('meena@example.com');
    expect((await api.refresh()).user.name).toBe('Meena');
  });

  it('wrong password, then log out ends the session', async () => {
    const api = createDemoAuthApi(0);
    await api.signUp(input);
    await api.verifyEmail(input.email, DEMO_CODE);
    await expect(api.logIn(input.email, 'wrong-password')).rejects.toMatchObject({ code: 'wrongPassword' });
    await api.logOut();
    await expect(api.refresh()).rejects.toMatchObject({ code: 'signedOut' });
  });

  it('a confirmed account is never overwritten by a new sign-up', async () => {
    const api = createDemoAuthApi(0);
    await api.signUp(input);
    await api.verifyEmail(input.email, DEMO_CODE);
    await api.signUp({ ...input, password: 'attacker-password' });
    await expect(api.logIn(input.email, 'attacker-password')).rejects.toMatchObject({ code: 'wrongPassword' });
    await expect(api.logIn(input.email, 'longenough')).resolves.toBeTruthy();
  });

  it('reset with the code changes the password', async () => {
    const api = createDemoAuthApi(0);
    await api.signUp(input);
    await api.verifyEmail(input.email, DEMO_CODE);
    await api.resetPassword(input.email, DEMO_CODE, 'a-new-password');
    await expect(api.logIn(input.email, 'a-new-password')).resolves.toBeTruthy();
  });
});
