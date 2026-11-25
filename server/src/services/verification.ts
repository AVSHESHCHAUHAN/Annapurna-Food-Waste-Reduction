import { randomUUID } from 'node:crypto';
import type { Repositories } from '../db/repositories.js';
import type { DocumentType, RegistrationKind, StoredUser } from '../types/index.js';
import { ApiError } from '../utils/errors.js';
import { sniffDocumentType, type DocumentStore, type StoredDocument } from './documents/index.js';
import { composeEmail, type Mailer } from './email/index.js';
import { maskAddress } from './email/azure.js';

/**
 * Businesses and NGOs prove who they are (PLAN.md §5, step 1.5):
 *  - a business: its 14-digit FSSAI licence number + the licence
 *  - an NGO: its NGO Darpan ID + its registration certificate
 * An admin checks the number on the government site (foscos.fssai.gov.in,
 * ngodarpan.gov.in) against the document, then approves or rejects with a
 * reason. Every state change is one guarded update (repositories.ts).
 */

export type VerificationDeps = {
  repos: Repositories;
  documents: DocumentStore;
  mailer: Mailer;
  now: () => Date;
};

/** A scanned licence or a phone photo of one fits easily. */
export const MAX_DOCUMENT_BYTES = 3 * 1024 * 1024;

const FSSAI = /^\d{14}$/;
/** NGO Darpan unique ID: state / year / 7 digits, e.g. DL/2017/0123456. */
const DARPAN = /^[A-Z]{2}\/\d{4}\/\d{7}$/;
/** A trust, society or Section 8 registration number: formats differ by
 *  state and registrar, so only its shape is checked; the admin reads the
 *  certificate. */
const REGISTRATION_NUMBER = /^[A-Z0-9][A-Z0-9 ./-]{2,59}$/;
const KINDS: readonly RegistrationKind[] = ['darpan', 'trust', 'society', 'section8'];

const EXTENSION: Record<DocumentType, string> = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' };

function onlyBusinessOrNgo(user: StoredUser): void {
  if (user.accountType === 'buyer') {
    throw new ApiError('Only businesses and NGOs are verified.', 403, undefined, 'wrong_role');
  }
}

/** Saves the document privately and returns its key, for the submission. */
export async function storeDocument(
  deps: VerificationDeps,
  user: StoredUser,
  dataUri: string
): Promise<{ key: string; type: DocumentType }> {
  onlyBusinessOrNgo(user);
  const comma = dataUri.indexOf(',');
  if (!dataUri.startsWith('data:') || comma < 0 || !dataUri.slice(0, comma).endsWith(';base64')) {
    throw new ApiError('That file could not be read.', 400, 'document', 'document_unreadable');
  }
  const data = Buffer.from(dataUri.slice(comma + 1), 'base64');
  if (data.length === 0) throw new ApiError('That file is empty.', 400, 'document', 'document_unreadable');
  if (data.length > MAX_DOCUMENT_BYTES) throw new ApiError('That file is too large.', 413, 'document', 'document_too_large');

  // The type comes from the file's own first bytes, not from its name or
  // what the browser says: a renamed program is not a PDF.
  const type = sniffDocumentType(data);
  if (!type) throw new ApiError('Send a PDF, JPG or PNG.', 400, 'document', 'document_type');

  const key = `users/${user.id}/${randomUUID()}${EXTENSION[type]}`;
  await deps.documents.put(key, data, type);
  return { key, type };
}

export type Submission = { fssaiNumber?: string; registrationId?: string; registrationKind?: string; documentKey: string };

export async function submitVerification(deps: VerificationDeps, user: StoredUser, input: Submission): Promise<StoredUser> {
  onlyBusinessOrNgo(user);
  if (user.verificationStatus === 'pending') {
    throw new ApiError('Your details are already being checked.', 409, undefined, 'already_pending');
  }
  if (user.verificationStatus === 'verified') {
    throw new ApiError('Your account is already verified.', 409, undefined, 'already_verified');
  }

  // A key from someone else's folder, or one that was never uploaded, is
  // refused: an applicant can only attach their own document.
  if (!input.documentKey.startsWith(`users/${user.id}/`)) {
    throw new ApiError('Upload your document again.', 400, 'document', 'document_missing');
  }
  const document = await deps.documents.get(input.documentKey);
  if (!document) throw new ApiError('Upload your document again.', 400, 'document', 'document_missing');

  const fssaiNumber = input.fssaiNumber?.replace(/\s+/g, '');
  if (user.accountType === 'business' && !FSSAI.test(fssaiNumber ?? '')) {
    throw new ApiError('An FSSAI licence number has 14 digits.', 400, 'fssaiNumber', 'fssai_invalid');
  }

  // An NGO either has an NGO Darpan ID, or (without one) the registration
  // number of its trust, society or Section 8 company.
  const kind = (input.registrationKind ?? 'darpan') as RegistrationKind;
  if (user.accountType === 'ngo' && !KINDS.includes(kind)) {
    throw new ApiError('Choose how your NGO is registered.', 400, 'registrationKind', 'registration_kind_invalid');
  }
  const registrationId =
    kind === 'darpan'
      ? input.registrationId?.replace(/\s+/g, '').toUpperCase()
      : input.registrationId?.trim().replace(/\s+/g, ' ').toUpperCase();
  if (user.accountType === 'ngo' && kind === 'darpan' && !DARPAN.test(registrationId ?? '')) {
    throw new ApiError('An NGO Darpan ID looks like DL/2017/0123456.', 400, 'registrationId', 'darpan_invalid');
  }
  if (user.accountType === 'ngo' && kind !== 'darpan' && !REGISTRATION_NUMBER.test(registrationId ?? '')) {
    throw new ApiError('Enter the registration number from the certificate.', 400, 'registrationId', 'registration_invalid');
  }

  const updated = await deps.repos.users.submitVerification(user.id, {
    ...(user.accountType === 'business' ? { fssaiNumber } : { registrationId, registrationKind: kind }),
    verificationDocKey: input.documentKey,
    verificationDocType: document.contentType,
    submittedAt: deps.now().toISOString(),
  });
  // The guard did not match: another request submitted first.
  if (!updated) throw new ApiError('Your details are already being checked.', 409, undefined, 'already_pending');
  return updated;
}

export type QueueItem = {
  id: string;
  accountType: StoredUser['accountType'];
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

export async function listPending(deps: VerificationDeps): Promise<QueueItem[]> {
  const users = await deps.repos.users.listPendingVerification(100);
  return users.map((u) => ({
    id: u.id,
    accountType: u.accountType,
    name: u.name,
    businessName: u.businessName,
    email: u.email,
    phone: u.phone,
    fssaiNumber: u.accountType === 'business' ? u.fssaiNumber : undefined,
    registrationId: u.accountType === 'ngo' ? u.registrationId : undefined,
    registrationKind: u.accountType === 'ngo' ? (u.registrationKind ?? 'darpan') : undefined,
    documentType: u.verificationDocType,
    submittedAt: u.verificationSubmittedAt,
  }));
}

export async function readDocument(deps: VerificationDeps, userId: string): Promise<StoredDocument> {
  const user = await deps.repos.users.findById(userId);
  if (!user?.verificationDocKey) throw ApiError.notFound('There is no document for that account.');
  const document = await deps.documents.get(user.verificationDocKey);
  if (!document) throw ApiError.notFound('There is no document for that account.');
  return document;
}

export type Decision = { approve: true } | { approve: false; reason: string };

export async function decide(deps: VerificationDeps, userId: string, decision: Decision): Promise<StoredUser> {
  const updated = await deps.repos.users.decideVerification(
    userId,
    decision.approve ? { status: 'verified', at: deps.now().toISOString() } : { status: 'rejected', note: decision.reason }
  );
  if (!updated) throw new ApiError('That account is not waiting for a decision.', 409, undefined, 'not_pending');

  // The decision stands even if the email fails; the applicant also sees it
  // on their account page. A failure is logged, never shown.
  try {
    await deps.mailer.send(
      decision.approve
        ? composeEmail('verification_approved', updated.email, updated.language)
        : composeEmail('verification_rejected', updated.email, updated.language, decision.reason)
    );
  } catch (err) {
    console.error('[verification] decision email failed', { to: maskAddress(updated.email), err });
  }
  return updated;
}
