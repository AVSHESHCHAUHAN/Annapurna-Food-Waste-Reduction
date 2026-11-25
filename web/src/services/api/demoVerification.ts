import { currentSession } from './currentSession';
import { demoStore } from './demoStore';
import { AuthError, type DocumentType, type User } from './types';
import type { QueueItem, VerificationApi } from './verification';

const FSSAI = /^\d{14}$/;
const DARPAN = /^[A-Z]{2}\/\d{4}\/\d{7}$/;
const REGISTRATION_NUMBER = /^[A-Z0-9][A-Z0-9 ./-]{2,59}$/;

/**
 * Test mode only (pull-request previews): the same rules as the server, on
 * test data in this tab. Every test account may open the admin queue, which
 * starts with two made-up applications, so the whole flow can be tried.
 */
export function createDemoVerificationApi(
  delayMs = 300,
  currentUser: () => User | undefined = () => currentSession.session?.user
): VerificationApi {
  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const STORE = 'annapurna.demo.verification';
  const saved = demoStore.load<{ uploads: [string, DocumentType][]; queue: QueueItem[] }>(STORE);
  const uploads = new Map<string, DocumentType>(saved?.uploads ?? []);
  const save = () => demoStore.save(STORE, { uploads: [...uploads.entries()], queue });
  const queue: QueueItem[] = saved?.queue ?? [
    {
      id: 'demo-business',
      accountType: 'business',
      name: 'Ramesh Sharma',
      businessName: 'Sharma Dhaba (test)',
      email: 'sharma.dhaba@example.com',
      fssaiNumber: '10020011000123',
      documentType: 'application/pdf',
      submittedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    },
    {
      id: 'demo-ngo',
      accountType: 'ngo',
      name: 'Anita Verma',
      businessName: 'Roti Bank Trust (test)',
      email: 'rotibank@example.com',
      registrationId: 'DL/2017/0123456',
      registrationKind: 'darpan',
      documentType: 'image/jpeg',
      submittedAt: new Date(Date.now() - 3_600_000).toISOString(),
    },
  ];

  const take = (id: string): QueueItem => {
    const index = queue.findIndex((q) => q.id === id);
    if (index < 0) throw new AuthError('invalid', undefined, 'not_pending');
    const [item] = queue.splice(index, 1);
    save();
    return item as QueueItem;
  };

  const asUser = (item: QueueItem, patch: Partial<User>): User => ({
    id: item.id,
    name: item.name,
    email: item.email,
    accountType: item.accountType,
    businessName: item.businessName,
    verificationStatus: 'pending',
    emailVerified: true,
    language: 'en',
    createdAt: new Date().toISOString(),
    ...patch,
  });

  return {
    async uploadDocument(dataUri) {
      await wait();
      const type = /^data:(application\/pdf|image\/jpeg|image\/png);base64,/.exec(dataUri)?.[1] as DocumentType | undefined;
      if (!type) throw new AuthError('invalid', 'document', 'document_type');
      const key = `demo/${crypto.randomUUID()}`;
      uploads.set(key, type);
      save();
      return { key, type };
    },

    async submit(input) {
      await wait();
      const user = currentUser();
      if (!user) throw new AuthError('signedOut');
      if (user.verificationStatus === 'pending') throw new AuthError('invalid', undefined, 'already_pending');
      const type = uploads.get(input.documentKey);
      if (!type) throw new AuthError('invalid', 'document', 'document_missing');
      if (user.accountType === 'business' && !FSSAI.test(input.fssaiNumber ?? '')) throw new AuthError('invalid', 'fssaiNumber', 'fssai_invalid');
      const kind = input.registrationKind ?? 'darpan';
      if (user.accountType === 'ngo' && kind === 'darpan' && !DARPAN.test(input.registrationId ?? '')) throw new AuthError('invalid', 'registrationId', 'darpan_invalid');
      if (user.accountType === 'ngo' && kind !== 'darpan' && !REGISTRATION_NUMBER.test(input.registrationId ?? '')) throw new AuthError('invalid', 'registrationId', 'registration_invalid');
      const submittedAt = new Date().toISOString();
      const next: User = {
        ...user,
        verificationStatus: 'pending',
        verificationDocType: type,
        verificationSubmittedAt: submittedAt,
        verificationNote: undefined,
        ...(user.accountType === 'business' ? { fssaiNumber: input.fssaiNumber } : { registrationId: input.registrationId, registrationKind: kind }),
      };
      queue.push({
        id: user.id,
        accountType: user.accountType,
        name: user.name,
        businessName: user.businessName,
        email: user.email,
        phone: user.phone,
        fssaiNumber: next.fssaiNumber,
        registrationId: next.registrationId,
        registrationKind: next.registrationKind,
        documentType: type,
        submittedAt,
      });
      save();
      return next;
    },

    async listPending() {
      await wait();
      return queue.map((q) => ({ ...q }));
    },

    // Test mode keeps no accounts or pickups of its own: only the queue is real here.
    async overview() {
      await wait();
      const week = Array.from({ length: 7 }, (_, i) => ({ day: new Date(Date.now() - (6 - i) * 86_400_000).toISOString().slice(0, 10), signups: 0, pickups: 0, servings: 0 }));
      return { accounts: { buyer: 0, ngo: 0, business: 0 }, pendingVerifications: queue.length, listingsLive: 0, pickupsToday: 0, servingsRescued: 0, week };
    },

    async downloadDocument() {
      await wait();
      return new Blob(['%PDF-1.4\n% Annapurna test document\n'], { type: 'application/pdf' });
    },

    async approve(id) {
      await wait();
      const item = take(id);
      const own = currentUser();
      if (own && own.id === id) return { ...own, verificationStatus: 'verified', verificationNote: undefined };
      return asUser(item, { verificationStatus: 'verified' });
    },

    async reject(id, reason) {
      await wait();
      const item = take(id);
      const own = currentUser();
      if (own && own.id === id) return { ...own, verificationStatus: 'rejected', verificationNote: reason };
      return asUser(item, { verificationStatus: 'rejected', verificationNote: reason });
    },
  };
}
