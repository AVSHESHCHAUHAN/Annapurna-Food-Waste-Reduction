import { ENV } from '../../config/env';
import { requireToken } from './currentSession';
import { createDemoVerificationApi } from './demoVerification';
import { request, requestFile } from './http';
import type { AccountType, DocumentType, RegistrationKind, User } from './types';

/** One application in the admin queue (server: services/verification.ts). */
export type QueueItem = {
  id: string;
  accountType: AccountType;
  name: string;
  businessName?: string;
  email: string;
  phone?: string;
  fssaiNumber?: string;
  registrationId?: string;
  registrationKind?: RegistrationKind;
  documentType?: DocumentType;
  submittedAt?: string;
};

export type Submission = { fssaiNumber?: string; registrationId?: string; registrationKind?: RegistrationKind; documentKey: string };

/** The admin's overview (server: GET /v1/admin/overview). Counts only. */
export type Overview = {
  accounts: { buyer: number; ngo: number; business: number };
  pendingVerifications: number;
  listingsLive: number;
  pickupsToday: number;
  servingsRescued: number;
  /** The last 7 days by Indian calendar day, today last. */
  week: { day: string; signups: number; pickups: number; servings: number }[];
};

export type VerificationApi = {
  /** The document as a data URI; returns the private key to submit with. */
  uploadDocument(dataUri: string): Promise<{ key: string; type: DocumentType }>;
  submit(input: Submission): Promise<User>;
  /** Admin only — the server refuses everyone else. */
  listPending(): Promise<QueueItem[]>;
  overview(): Promise<Overview>;
  downloadDocument(userId: string): Promise<Blob>;
  approve(userId: string): Promise<User>;
  reject(userId: string, reason: string): Promise<User>;
};

const admin = (id: string) => `/v1/admin/verifications/${encodeURIComponent(id)}`;

export const realVerificationApi: VerificationApi = {
  uploadDocument: async (document) => request('/v1/verification/document', { body: { document }, token: await requireToken() }),
  submit: async (input) => request('/v1/verification', { body: input, token: await requireToken() }),
  listPending: async () =>
    (await request<{ items: QueueItem[] }>('/v1/admin/verifications', { method: 'GET', token: await requireToken() })).items,
  overview: async () => request<Overview>('/v1/admin/overview', { method: 'GET', token: await requireToken() }),
  downloadDocument: async (id) => requestFile(`${admin(id)}/document`, await requireToken()),
  approve: async (id) => request(`${admin(id)}/approve`, { token: await requireToken() }),
  reject: async (id, reason) => request(`${admin(id)}/reject`, { body: { reason }, token: await requireToken() }),
};

/** Rule 2: screens call this, never fetch. Test mode swaps in test data. */
export const verificationApi: VerificationApi = ENV.DEMO_MODE ? createDemoVerificationApi() : realVerificationApi;
