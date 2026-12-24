import { StorageQuota } from '../types';
import { normalizeVaultPath } from './merge';
import {
  AccountProfile,
  RemoteChangeBatch,
  RemoteChangeItem,
  RemoteFileMeta,
  StorageProvider,
} from './storageProvider';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
export const GDRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

interface GDriveTokenState {
  accessToken: string | null;
  expiresAt: number;
  email: string | null;
  displayName: string | null;
}

// Keep OAuth access token strictly in JS memory (never persisted to localStorage/IndexedDB)
const memoryTokenState: GDriveTokenState = {
  accessToken: null,
  expiresAt: 0,
  email: null,
  displayName: null,
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => { requestAccessToken: (override?: { prompt?: string }) => void };
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export class GDriveAuthError extends Error {
  constructor(message = 'Google Drive authorization expired or missing.') {
    super(message);
    this.name = 'GDriveAuthError';
  }
}

export function getGDriveTokenState(): Readonly<GDriveTokenState> {
  if (memoryTokenState.accessToken && Date.now() >= memoryTokenState.expiresAt - 15_000) {
    memoryTokenState.accessToken = null;
    memoryTokenState.expiresAt = 0;
  }
  return memoryTokenState;
}

export function hasValidGDriveToken(): boolean {
  return Boolean(getGDriveTokenState().accessToken);
}

export function clearGDriveToken(): void {
  const token = memoryTokenState.accessToken;
  memoryTokenState.accessToken = null;
  memoryTokenState.expiresAt = 0;
  memoryTokenState.email = null;
  memoryTokenState.displayName = null;
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // ignore revoke network failures on sign-out
    }
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityServices(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity Services')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Could not load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

/**
 * Initiates an in-browser Google Identity Services OAuth Token Client request
 * using the user-provided public Google OAuth Client ID and drive.appdata scope.
 */
export async function requestGDriveAccessToken(
  clientId: string,
  prompt: '' | 'consent' = 'consent'
): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new GDriveAuthError('Enter a Google OAuth Client ID in Settings first.');
  }
  await loadGoogleIdentityServices();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new GDriveAuthError('Google Identity Services unavailable in this browser.');
  }

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmed,
      scope: GDRIVE_APPDATA_SCOPE,
      prompt,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new GDriveAuthError(resp.error_description || resp.error || 'OAuth authorization cancelled.'));
          return;
        }
        const ttlMs = (resp.expires_in ?? 3500) * 1000;
        memoryTokenState.accessToken = resp.access_token;
        memoryTokenState.expiresAt = Date.now() + ttlMs;
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new GDriveAuthError(err.message || err.type || 'OAuth popup failed or was closed.'));
      },
    });
    tokenClient.requestAccessToken({ prompt });
  });
}

function compactHash(hash: string): string {
  // Keep appProperties key+value ("h" + value) well below Google's 124-byte limit
  return hash.replace(/[^a-fA-F0-9]/g, '').slice(0, 48);
}

function compactDeviceId(deviceId: string): string {
  return deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'web';
}

function mapDriveFile(raw: {
  id: string;
  name?: string;
  trashed?: boolean;
  createdTime?: string;
  modifiedTime?: string;
  size?: string;
  appProperties?: { h?: string; d?: string };
}): RemoteFileMeta {
  return {
    id: raw.id,
    path: normalizeVaultPath(raw.name || ''),
    contentHash: raw.appProperties?.h ?? null,
    deviceId: raw.appProperties?.d ?? null,
    createdTime: raw.createdTime,
    modifiedTime: raw.modifiedTime,
    trashed: Boolean(raw.trashed),
    sizeBytes: raw.size ? Number(raw.size) : undefined,
  };
}

/**
 * Exponential backoff with jitter on HTTP 403 / 429 / 5xx responses.
 */
async function fetchWithBackoff(
  url: string,
  init: RequestInit,
  maxRetries = 4
): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, init);
    if (res.status === 401) {
      memoryTokenState.accessToken = null;
      memoryTokenState.expiresAt = 0;
      throw new GDriveAuthError('Google Drive session expired. Please reconnect.');
    }
    const retryable =
      res.status === 403 ||
      res.status === 429 ||
      (res.status >= 500 && res.status <= 599);

    if (!retryable || attempt >= maxRetries) {
      return res;
    }

    const baseDelay = 450 * Math.pow(2, attempt);
    const jitter = Math.random() * 250;
    await new Promise((r) => setTimeout(r, baseDelay + jitter));
    attempt++;
  }
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  content: string,
  boundary: string
): string {
  return [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/markdown; charset=UTF-8',
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');
}

export class GoogleDriveProvider implements StorageProvider {
  private getToken(): string {
    const state = getGDriveTokenState();
    if (!state.accessToken) {
      throw new GDriveAuthError();
    }
    return state.accessToken;
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.getToken()}`,
      ...extra,
    };
  }

  async initCursor(): Promise<string> {
    const url = `${DRIVE_API_BASE}/changes/startPageToken?spaces=appDataFolder`;
    const res = await fetchWithBackoff(url, { headers: this.authHeaders() });
    if (!res.ok) {
      throw new Error(`Failed to initialize Drive sync cursor (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { startPageToken: string };
    return data.startPageToken;
  }

  async listAll(): Promise<RemoteFileMeta[]> {
    const files: RemoteFileMeta[] = [];
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        pageSize: '200',
        q: 'trashed = false',
        fields: 'nextPageToken,files(id,name,trashed,createdTime,modifiedTime,size,appProperties)',
      });
      if (pageToken) params.set('pageToken', pageToken);

      const res = await fetchWithBackoff(`${DRIVE_API_BASE}/files?${params.toString()}`, {
        headers: this.authHeaders(),
      });
      if (!res.ok) {
        throw new Error(`Failed to list appDataFolder files (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as {
        nextPageToken?: string;
        files?: Array<{
          id: string;
          name?: string;
          trashed?: boolean;
          createdTime?: string;
          modifiedTime?: string;
          size?: string;
          appProperties?: { h?: string; d?: string };
        }>;
      };
      for (const f of data.files ?? []) {
        if (f.name) files.push(mapDriveFile(f));
      }
      pageToken = data.nextPageToken;
    } while (pageToken);

    return files;
  }

  async listChanges(pageToken: string): Promise<RemoteChangeBatch> {
    const collected: RemoteChangeItem[] = [];
    let cursor: string | undefined = pageToken;
    let newStartPageToken = pageToken;

    while (cursor) {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        pageToken: cursor,
        pageSize: '200',
        includeRemoved: 'true',
        fields:
          'nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,trashed,createdTime,modifiedTime,size,appProperties))',
      });

      const res = await fetchWithBackoff(`${DRIVE_API_BASE}/changes?${params.toString()}`, {
        headers: this.authHeaders(),
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch Drive changes (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as {
        nextPageToken?: string;
        newStartPageToken?: string;
        changes?: Array<{
          fileId: string;
          removed?: boolean;
          file?: {
            id: string;
            name?: string;
            trashed?: boolean;
            createdTime?: string;
            modifiedTime?: string;
            size?: string;
            appProperties?: { h?: string; d?: string };
          };
        }>;
      };

      for (const ch of data.changes ?? []) {
        collected.push({
          fileId: ch.fileId,
          removed: Boolean(ch.removed || ch.file?.trashed),
          file: ch.file ? mapDriveFile(ch.file) : undefined,
        });
      }

      if (data.newStartPageToken) {
        newStartPageToken = data.newStartPageToken;
      }
      cursor = data.nextPageToken;
    }

    return {
      changes: collected,
      newStartPageToken,
    };
  }

  async download(remoteId: string): Promise<string> {
    const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(remoteId)}?alt=media`;
    const res = await fetchWithBackoff(url, { headers: this.authHeaders() });
    if (!res.ok) {
      throw new Error(`Failed to download remote note ${remoteId} (HTTP ${res.status}).`);
    }
    return res.text();
  }

  /**
   * Reserves a Drive file ID inside appDataFolder (singular `space=appDataFolder`).
   * Call and persist locally BEFORE uploading so retries never create duplicates.
   */
  async reserveId(): Promise<string> {
    const url = `${DRIVE_API_BASE}/files/generateIds?count=1&space=appDataFolder`;
    const res = await fetchWithBackoff(url, { headers: this.authHeaders() });
    if (!res.ok) {
      throw new Error(`Failed to reserve Drive file ID (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { ids?: string[] };
    const id = data.ids?.[0];
    if (!id) throw new Error('Drive API did not return a reserved file ID.');
    return id;
  }

  async create(params: {
    id?: string;
    path: string;
    content: string;
    contentHash: string;
    deviceId: string;
  }): Promise<RemoteFileMeta> {
    const safePath = normalizeVaultPath(params.path);
    const metadata: Record<string, unknown> = {
      name: safePath,
      parents: ['appDataFolder'],
      mimeType: 'text/markdown',
      appProperties: {
        h: compactHash(params.contentHash),
        d: compactDeviceId(params.deviceId),
      },
    };
    if (params.id) {
      metadata.id = params.id;
    }

    const boundary = `lumina_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const body = buildMultipartBody(metadata, params.content, boundary);

    const url = `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,trashed,createdTime,modifiedTime,size,appProperties`;
    const res = await fetchWithBackoff(url, {
      method: 'POST',
      headers: this.authHeaders({
        'Content-Type': `multipart/related; boundary=${boundary}`,
      }),
      body,
    });
    if (!res.ok) {
      throw new Error(`Failed to upload new file "${safePath}" (HTTP ${res.status}).`);
    }
    const data = await res.json();
    return mapDriveFile(data);
  }

  async update(params: {
    id: string;
    path: string;
    content: string;
    contentHash: string;
    deviceId: string;
  }): Promise<RemoteFileMeta> {
    const safePath = normalizeVaultPath(params.path);
    const metadata: Record<string, unknown> = {
      name: safePath,
      appProperties: {
        h: compactHash(params.contentHash),
        d: compactDeviceId(params.deviceId),
      },
    };

    const boundary = `lumina_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const body = buildMultipartBody(metadata, params.content, boundary);

    const url = `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(params.id)}?uploadType=multipart&fields=id,name,trashed,createdTime,modifiedTime,size,appProperties`;
    const res = await fetchWithBackoff(url, {
      method: 'PATCH',
      headers: this.authHeaders({
        'Content-Type': `multipart/related; boundary=${boundary}`,
      }),
      body,
    });
    if (!res.ok) {
      throw new Error(`Failed to update remote file "${safePath}" (HTTP ${res.status}).`);
    }
    const data = await res.json();
    return mapDriveFile(data);
  }

  async delete(remoteId: string): Promise<void> {
    const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(remoteId)}`;
    const res = await fetchWithBackoff(url, {
      method: 'DELETE',
      headers: this.authHeaders(),
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`Failed to delete remote file (HTTP ${res.status}).`);
    }
  }

  async getQuota(): Promise<{ quota: StorageQuota; profile: AccountProfile }> {
    const url = `${DRIVE_API_BASE}/about?fields=storageQuota,user(emailAddress,displayName)`;
    const res = await fetchWithBackoff(url, { headers: this.authHeaders() });
    if (!res.ok) {
      throw new Error(`Failed to read Google Drive quota (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as {
      storageQuota?: {
        usage?: string;
        limit?: string;
        usageInDrive?: string;
      };
      user?: {
        emailAddress?: string;
        displayName?: string;
      };
    };

    const quota: StorageQuota = {
      usageBytes: Number(data.storageQuota?.usage ?? 0),
      limitBytes: data.storageQuota?.limit ? Number(data.storageQuota.limit) : null,
      usageInDriveBytes: data.storageQuota?.usageInDrive
        ? Number(data.storageQuota.usageInDrive)
        : null,
    };

    const profile: AccountProfile = {
      email: data.user?.emailAddress ?? null,
      displayName: data.user?.displayName ?? null,
    };

    memoryTokenState.email = profile.email;
    memoryTokenState.displayName = profile.displayName;

    return { quota, profile };
  }
}
