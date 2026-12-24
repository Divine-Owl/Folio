import { StorageQuota } from '../types';

export interface RemoteFileMeta {
  id: string;
  /** Flat relative vault path stored as Drive file name (e.g. "Projects/Alpha/Launch Plan.md") */
  path: string;
  /** Compact SHA-256 hash stored in appProperties.h */
  contentHash: string | null;
  /** Short device identifier stored in appProperties.d */
  deviceId: string | null;
  createdTime?: string;
  modifiedTime?: string;
  trashed?: boolean;
  sizeBytes?: number;
}

export interface RemoteChangeItem {
  fileId: string;
  removed: boolean;
  file?: RemoteFileMeta;
}

export interface RemoteChangeBatch {
  changes: RemoteChangeItem[];
  newStartPageToken: string;
}

export interface AccountProfile {
  email: string | null;
  displayName: string | null;
}

/**
 * Abstract cloud storage contract implemented by GoogleDriveProvider
 * (and extensible for future local/WebDAV/S3 sync adapters).
 */
export interface StorageProvider {
  initCursor(): Promise<string>;
  listAll(): Promise<RemoteFileMeta[]>;
  listChanges(pageToken: string): Promise<RemoteChangeBatch>;
  download(remoteId: string): Promise<string>;
  reserveId(): Promise<string>;
  create(params: {
    id?: string;
    path: string;
    content: string;
    contentHash: string;
    deviceId: string;
  }): Promise<RemoteFileMeta>;
  update(params: {
    id: string;
    path: string;
    content: string;
    contentHash: string;
    deviceId: string;
  }): Promise<RemoteFileMeta>;
  delete(remoteId: string): Promise<void>;
  getQuota(): Promise<{ quota: StorageQuota; profile: AccountProfile }>;
}
