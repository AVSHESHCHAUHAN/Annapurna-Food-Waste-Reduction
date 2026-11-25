import { describe, expect, it } from 'vitest';
import { createDemoVerificationApi } from './demoVerification';
import type { User } from './types';

const business: User = {
  id: 'u1',
  name: 'Meena',
  email: 'meena@example.com',
  accountType: 'business',
  businessName: 'Meena Foods',
  verificationStatus: 'unverified',
  emailVerified: true,
  language: 'en',
  createdAt: '',
};

describe('test-mode verification follows the server rules', () => {
  it('upload, submit, then the application waits in the admin queue until approved', async () => {
    const api = createDemoVerificationApi(0, () => business);
    const { key } = await api.uploadDocument('data:application/pdf;base64,JVBERi0=');
    await expect(api.submit({ fssaiNumber: '123', documentKey: key })).rejects.toMatchObject({ serverCode: 'fssai_invalid' });
    const pending = await api.submit({ fssaiNumber: '12345678901234', documentKey: key });
    expect(pending.verificationStatus).toBe('pending');
    expect((await api.listPending()).map((q) => q.id)).toContain('u1');
    expect((await api.approve('u1')).verificationStatus).toBe('verified');
    await expect(api.approve('u1')).rejects.toMatchObject({ serverCode: 'not_pending' });
  });

  it('refuses a document that was never uploaded, and files that are not PDF/JPG/PNG', async () => {
    const api = createDemoVerificationApi(0, () => business);
    await expect(api.submit({ fssaiNumber: '12345678901234', documentKey: 'nope' })).rejects.toMatchObject({ serverCode: 'document_missing' });
    await expect(api.uploadDocument('data:application/zip;base64,UEs=')).rejects.toMatchObject({ serverCode: 'document_type' });
  });

  it('a rejection carries the reason', async () => {
    const api = createDemoVerificationApi(0, () => business);
    const rejected = await api.reject('demo-ngo', 'The certificate is cut off.');
    expect(rejected.verificationStatus).toBe('rejected');
    expect(rejected.verificationNote).toBe('The certificate is cut off.');
  });
});
