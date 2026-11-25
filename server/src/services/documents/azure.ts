import { ManagedIdentityCredential } from '@azure/identity';
import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import type { DocumentType } from '../../types/index.js';
import type { DocumentStore, StoredDocument } from './index.js';

/**
 * Azure Blob Storage, private container. The App Service signs in with its
 * own managed identity (role "Storage Blob Data Contributor" on the storage
 * account), so no storage key or connection string exists anywhere.
 */
export class AzureDocumentStore implements DocumentStore {
  readonly kind = 'azure' as const;

  constructor(private readonly container: Pick<ContainerClient, 'getBlockBlobClient' | 'getBlobClient'>) {}

  /**
   * Startup check: does this private container exist, and can the server
   * reach it? A missing one made every photo upload fail with only a
   * generic error (2026-11-25). Never throws; the answer is for the log.
   */
  static async check(accountUrl: string, containerName: string): Promise<'ok' | 'missing' | 'unreachable'> {
    try {
      const service = new BlobServiceClient(accountUrl, new ManagedIdentityCredential());
      return (await service.getContainerClient(containerName).exists()) ? 'ok' : 'missing';
    } catch {
      return 'unreachable';
    }
  }

  static fromAccountUrl(accountUrl: string, containerName: string): AzureDocumentStore {
    const service = new BlobServiceClient(accountUrl, new ManagedIdentityCredential());
    return new AzureDocumentStore(service.getContainerClient(containerName));
  }

  async put(key: string, data: Buffer, contentType: DocumentType): Promise<void> {
    await this.container.getBlockBlobClient(key).uploadData(data, { blobHTTPHeaders: { blobContentType: contentType } });
  }

  async delete(key: string): Promise<void> {
    await this.container.getBlobClient(key).deleteIfExists();
  }

  async get(key: string): Promise<StoredDocument | null> {
    const blob = this.container.getBlobClient(key);
    try {
      const properties = await blob.getProperties();
      const data = await blob.downloadToBuffer();
      return { data, contentType: (properties.contentType ?? 'application/octet-stream') as DocumentType };
    } catch (err) {
      if ((err as { statusCode?: number }).statusCode === 404) return null;
      throw err;
    }
  }
}
