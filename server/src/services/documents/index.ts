import type { DocumentType } from '../../types/index.js';

/**
 * Private storage for verification documents (FSSAI licences, NGO
 * registrations). Never a public URL: these show addresses, names and licence
 * numbers. Admins read a document only through the admin-only route, which
 * streams it from here.
 */
export type StoredDocument = { data: Buffer; contentType: DocumentType };

export interface DocumentStore {
  readonly kind: 'memory' | 'azure';
  put(key: string, data: Buffer, contentType: DocumentType): Promise<void>;
  /** Null when there is no such document. */
  get(key: string): Promise<StoredDocument | null>;
  /** Gone for good; nothing happens if it never existed. */
  delete(key: string): Promise<void>;
}

/** Development and tests: kept in this process, gone on restart. */
export class MemoryDocumentStore implements DocumentStore {
  readonly kind = 'memory' as const;
  private readonly docs = new Map<string, StoredDocument>();

  async put(key: string, data: Buffer, contentType: DocumentType): Promise<void> {
    this.docs.set(key, { data: Buffer.from(data), contentType });
  }

  async get(key: string): Promise<StoredDocument | null> {
    const doc = this.docs.get(key);
    return doc ? { data: Buffer.from(doc.data), contentType: doc.contentType } : null;
  }

  async delete(key: string): Promise<void> {
    this.docs.delete(key);
  }
}

/** The file's type from its first bytes. What the browser claims is ignored. */
export function sniffDocumentType(data: Buffer): DocumentType | null {
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}
