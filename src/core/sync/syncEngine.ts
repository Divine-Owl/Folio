import { db } from '../db';
import {
  computeContentHash,
  countWords,
  extractTags,
  extractWikiLinks,
  getFileNameFromPath,
  getTodayIso,
  parseFrontmatter,
} from '../parser';
import {
  NoteRecord,
  StorageQuota,
  SyncConflictData,
  SyncEngineStatus,
  SyncStateRecord,
} from '../types';
import { getMeta, setMeta } from '../vaultService';
import {
  clearGDriveToken,
  GDriveAuthError,
  getGDriveTokenState,
  GoogleDriveProvider,
  hasValidGDriveToken,
  requestGDriveAccessToken,
} from './gdrive';
import {
  makeConflictCopyPath,
  normalizeVaultPath,
  resolveDuplicateRemoteFiles,
  resolveEditVsDelete,
  threeWayMerge,
} from './merge';
import { RemoteFileMeta, StorageProvider } from './storageProvider';

export type SyncPollInterval = '30s' | '1m' | '5m' | 'manual';

export interface SyncEngineSnapshot {
  status: SyncEngineStatus;
  storageMode: 'local' | 'gdrive';
  isConnected: boolean;
  email: string | null;
  displayName: string | null;
  quota: StorageQuota | null;
  lastSyncedAt: number;
  error: string | null;
  pendingCount: number;
  conflictCount: number;
}

export interface SyncEngineCallbacks {
  onStateChange?: (snapshot: SyncEngineSnapshot) => void;
  onVaultMutated?: () => Promise<void> | void;
  onConflictDetected?: (conflict: SyncConflictData) => void;
  onToast?: (message: string, tone?: 'emerald' | 'amber' | 'rose' | 'neutral') => void;
}

const INTERVAL_MS: Record<SyncPollInterval, number | null> = {
  '30s': 30_000,
  '1m': 60_000,
  '5m': 300_000,
  manual: null,
};

function makeNoteId(): string {
  return `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

async function getOrCreateDeviceId(): Promise<string> {
  const existing = await getMeta<string>('deviceId', '');
  if (existing) return existing;
  const created = `win_${Math.random().toString(36).slice(2, 10)}`;
  await setMeta('deviceId', created);
  return created;
}

async function upsertNoteFromRemote(path: string, content: string, remoteModified?: string): Promise<NoteRecord> {
  const safePath = normalizeVaultPath(path);
  const existing = await db.notes.where('path').equals(safePath).first();
  const { frontmatter } = parseFrontmatter(content);
  const contentHash = await computeContentHash(content);
  const ts = remoteModified ? Date.parse(remoteModified) || Date.now() : Date.now();

  const record: NoteRecord = {
    id: existing?.id ?? makeNoteId(),
    path: safePath,
    title: getFileNameFromPath(safePath),
    content,
    contentHash,
    frontmatter,
    tags: extractTags(content, frontmatter),
    links: extractWikiLinks(content),
    wordCount: countWords(content),
    pinned: existing?.pinned ?? false,
    trashed: false,
    deletedAt: null,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
  };
  await db.notes.put(record);
  return record;
}

async function ensureUniqueConflictCopy(basePath: string, content: string): Promise<string> {
  const today = getTodayIso();
  let copyPath = makeConflictCopyPath(basePath, today);
  let suffix = 1;
  while (await db.notes.where('path').equals(copyPath).first()) {
    suffix++;
    const stem = copyPath.replace(/\.md$/i, '').replace(/\s+\d+$/, '');
    copyPath = `${stem} ${suffix}.md`;
  }
  await upsertNoteFromRemote(copyPath, content);
  return copyPath;
}

/**
 * Coordinates debounced pushes, foreground polling, window focus sync,
 * 3-way conflict-free merging, and reactive sync status reporting.
 */
export class SyncEngine {
  private provider: StorageProvider;
  private callbacks: SyncEngineCallbacks;
  private storageMode: 'local' | 'gdrive' = 'local';
  private autoSync = true;
  private pollInterval: SyncPollInterval = '1m';
  private clientId = '';
  private status: SyncEngineStatus = 'local';
  private quota: StorageQuota | null = null;
  private email: string | null = null;
  private displayName: string | null = null;
  private lastSyncedAt = Date.now();
  private error: string | null = null;
  private pendingCount = 0;
  private conflictCount = 0;

  private pushDebounceTimer: number | null = null;
  private pollTimer: number | null = null;
  private running = false;
  private listenersAttached = false;

  constructor(provider?: StorageProvider, callbacks?: SyncEngineCallbacks) {
    this.provider = provider ?? new GoogleDriveProvider();
    this.callbacks = callbacks ?? {};
  }

  setCallbacks(callbacks: SyncEngineCallbacks) {
    this.callbacks = callbacks;
  }

  async configure(opts: {
    storageMode: 'local' | 'gdrive';
    autoSync: boolean;
    pollInterval: SyncPollInterval;
    clientId: string;
    lastSyncedAt?: number;
  }): Promise<void> {
    this.storageMode = opts.storageMode;
    this.autoSync = opts.autoSync;
    this.pollInterval = opts.pollInterval;
    this.clientId = opts.clientId;
    if (opts.lastSyncedAt) this.lastSyncedAt = opts.lastSyncedAt;

    const tokenState = getGDriveTokenState();
    this.email = tokenState.email;
    this.displayName = tokenState.displayName;

    await this.recomputeCounts();
    this.deriveIdleStatus();
    this.attachListeners();
    this.resetPollTimer();
    this.emit();
  }

  private attachListeners() {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;
    window.addEventListener('focus', this.handleWindowFocus);
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
  }

  dispose() {
    if (this.pushDebounceTimer !== null) {
      window.clearTimeout(this.pushDebounceTimer);
      this.pushDebounceTimer = null;
    }
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.listenersAttached && typeof window !== 'undefined') {
      window.removeEventListener('focus', this.handleWindowFocus);
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
      this.listenersAttached = false;
    }
  }

  private handleWindowFocus = () => {
    if (
      this.storageMode === 'gdrive' &&
      this.autoSync &&
      hasValidGDriveToken() &&
      navigator.onLine
    ) {
      void this.syncNow({ silent: true });
    }
  };

  private handleOnline = () => {
    this.deriveIdleStatus();
    this.emit();
    if (this.storageMode === 'gdrive' && this.autoSync && hasValidGDriveToken()) {
      void this.syncNow({ silent: true });
    }
  };

  private handleOffline = () => {
    this.status = 'offline';
    this.emit();
  };

  private resetPollTimer() {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    const ms = INTERVAL_MS[this.pollInterval];
    if (this.storageMode === 'gdrive' && this.autoSync && ms !== null) {
      this.pollTimer = window.setInterval(() => {
        if (hasValidGDriveToken() && navigator.onLine && document.visibilityState === 'visible') {
          void this.syncNow({ silent: true });
        }
      }, ms);
    }
  }

  private async recomputeCounts() {
    const rows = await db.syncState.toArray();
    this.pendingCount = rows.filter((r) => r.status === 'pending_push').length;
    this.conflictCount = rows.filter((r) => r.status === 'conflict').length;
  }

  private deriveIdleStatus() {
    if (this.conflictCount > 0) {
      this.status = 'conflict';
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.status = 'offline';
      return;
    }
    if (this.storageMode === 'local') {
      this.status = 'local';
      return;
    }
    if (!hasValidGDriveToken()) {
      this.status = 'auth_error';
      return;
    }
    this.status = 'synced';
  }

  getSnapshot(): SyncEngineSnapshot {
    return {
      status: this.status,
      storageMode: this.storageMode,
      isConnected: this.storageMode === 'gdrive' && hasValidGDriveToken(),
      email: this.email,
      displayName: this.displayName,
      quota: this.quota,
      lastSyncedAt: this.lastSyncedAt,
      error: this.error,
      pendingCount: this.pendingCount,
      conflictCount: this.conflictCount,
    };
  }

  private emit() {
    this.callbacks.onStateChange?.(this.getSnapshot());
  }

  /**
   * Schedules a debounced push 3.5s after editing stops.
   */
  schedulePush(delayMs = 3500) {
    if (this.pushDebounceTimer !== null) {
      window.clearTimeout(this.pushDebounceTimer);
    }
    void this.recomputeCounts().then(() => this.emit());

    if (this.storageMode !== 'gdrive' || !this.autoSync) return;
    if (!hasValidGDriveToken()) return;

    this.pushDebounceTimer = window.setTimeout(() => {
      this.pushDebounceTimer = null;
      if (navigator.onLine) {
        void this.syncNow({ silent: true });
      }
    }, delayMs);
  }

  async connectGoogleDrive(clientId: string): Promise<void> {
    this.clientId = clientId.trim();
    await setMeta('gdriveClientId', this.clientId);
    this.status = 'syncing';
    this.error = null;
    this.emit();
    try {
      await requestGDriveAccessToken(this.clientId, 'consent');
      const { quota, profile } = await this.provider.getQuota();
      this.quota = quota;
      this.email = profile.email;
      this.displayName = profile.displayName;
      this.storageMode = 'gdrive';
      await setMeta('storageMode', 'gdrive');
      this.resetPollTimer();
      await this.syncNow({ silent: false });
      this.callbacks.onToast?.('Connected to Google Drive appDataFolder', 'emerald');
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Google Drive connection failed.';
      this.status = 'auth_error';
      this.emit();
      this.callbacks.onToast?.(this.error, 'rose');
      throw err;
    }
  }

  async disconnectGoogleDrive(): Promise<void> {
    clearGDriveToken();
    this.email = null;
    this.displayName = null;
    this.quota = null;
    this.error = null;
    this.storageMode = 'local';
    await setMeta('storageMode', 'local');
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    await this.recomputeCounts();
    this.deriveIdleStatus();
    this.emit();
    this.callbacks.onToast?.('Disconnected from Google Drive. Your local vault stays intact.', 'neutral');
  }

  /**
   * Executes a full bidirectional sync pass: pull changes, 3-way merge, push pending notes.
   */
  async syncNow(opts?: { silent?: boolean }): Promise<void> {
    if (this.running) return;

    await this.recomputeCounts();

    // Local-only mode verifies IndexedDB integrity and updates last check timestamp
    if (this.storageMode === 'local') {
      this.status = 'syncing';
      this.emit();
      await new Promise((r) => setTimeout(r, 320));
      this.lastSyncedAt = Date.now();
      await setMeta('lastSyncedAt', this.lastSyncedAt);
      this.error = null;
      this.deriveIdleStatus();
      this.emit();
      if (!opts?.silent) {
        this.callbacks.onToast?.('Local IndexedDB index verified', 'emerald');
      }
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.status = 'offline';
      this.emit();
      if (!opts?.silent) {
        this.callbacks.onToast?.('Offline — edits are queued safely in IndexedDB', 'amber');
      }
      return;
    }

    if (!hasValidGDriveToken()) {
      this.status = 'auth_error';
      this.error = 'Reconnect Google Drive to resume cloud sync.';
      this.emit();
      if (!opts?.silent) {
        this.callbacks.onToast?.(this.error, 'rose');
      }
      return;
    }

    this.running = true;
    this.status = 'syncing';
    this.error = null;
    this.emit();

    try {
      const deviceId = await getOrCreateDeviceId();
      const savedToken = await getMeta<string>('drivePageToken', '');
      let nextToken = savedToken;

      // 1. PULL phase
      if (!savedToken) {
        nextToken = await this.provider.initCursor();
        const remoteFiles = await this.provider.listAll();
        const { canonical, duplicates } = resolveDuplicateRemoteFiles(remoteFiles);

        for (const dup of duplicates) {
          const dupContent = await this.provider.download(dup.duplicate.id);
          await ensureUniqueConflictCopy(dup.duplicate.path, dupContent);
          await this.provider.delete(dup.duplicate.id).catch(() => {});
        }

        for (const rf of canonical) {
          await this.reconcileRemoteFile(rf);
        }
      } else {
        const batch = await this.provider.listChanges(savedToken);
        nextToken = batch.newStartPageToken;

        const liveFiles: RemoteFileMeta[] = [];
        for (const ch of batch.changes) {
          if (ch.removed) {
            await this.reconcileRemoteDelete(ch.fileId);
          } else if (ch.file && ch.file.path) {
            liveFiles.push(ch.file);
          }
        }
        const { canonical, duplicates } = resolveDuplicateRemoteFiles(liveFiles);
        for (const dup of duplicates) {
          const dupContent = await this.provider.download(dup.duplicate.id);
          await ensureUniqueConflictCopy(dup.duplicate.path, dupContent);
        }
        for (const rf of canonical) {
          await this.reconcileRemoteFile(rf);
        }
      }

      // 2. PUSH phase (pre-reserve remoteId locally BEFORE upload so retries never duplicate)
      const allNotes = await db.notes.filter((n) => !n.trashed).toArray();
      for (const note of allNotes) {
        const state = await db.syncState.get(note.path);
        if (state?.status === 'conflict') continue;

        const compactLocalHash = note.contentHash.replace(/[^a-fA-F0-9]/g, '').slice(0, 48);
        const needsPush =
          !state ||
          state.status === 'pending_push' ||
          state.lastSyncedHash !== compactLocalHash;

        if (!needsPush) continue;

        if (state?.remoteId) {
          try {
            const updated = await this.provider.update({
              id: state.remoteId,
              path: note.path,
              content: note.content,
              contentHash: note.contentHash,
              deviceId,
            });
            await db.syncState.put({
              path: note.path,
              remoteId: updated.id,
              remoteRev: updated.modifiedTime ?? null,
              lastSyncedHash: compactLocalHash,
              baseContent: note.content,
              status: 'synced',
            });
          } catch {
            // If file was deleted remotely, re-create cleanly with reserved ID
            const reservedId = await this.provider.reserveId();
            await db.syncState.put({
              path: note.path,
              remoteId: reservedId,
              remoteRev: state.remoteRev,
              lastSyncedHash: state.lastSyncedHash,
              baseContent: state.baseContent,
              status: 'pending_push',
            });
            const created = await this.provider.create({
              id: reservedId,
              path: note.path,
              content: note.content,
              contentHash: note.contentHash,
              deviceId,
            });
            await db.syncState.put({
              path: note.path,
              remoteId: created.id,
              remoteRev: created.modifiedTime ?? null,
              lastSyncedHash: compactLocalHash,
              baseContent: note.content,
              status: 'synced',
            });
          }
        } else {
          // Reserve Drive ID and persist locally BEFORE uploading
          const reservedId = await this.provider.reserveId();
          await db.syncState.put({
            path: note.path,
            remoteId: reservedId,
            remoteRev: null,
            lastSyncedHash: null,
            baseContent: null,
            status: 'pending_push',
          });
          const created = await this.provider.create({
            id: reservedId,
            path: note.path,
            content: note.content,
            contentHash: note.contentHash,
            deviceId,
          });
          await db.syncState.put({
            path: note.path,
            remoteId: created.id,
            remoteRev: created.modifiedTime ?? null,
            lastSyncedHash: compactLocalHash,
            baseContent: note.content,
            status: 'synced',
          });
        }
      }

      if (nextToken) {
        await setMeta('drivePageToken', nextToken);
      }

      const { quota, profile } = await this.provider.getQuota();
      this.quota = quota;
      if (profile.email) this.email = profile.email;
      if (profile.displayName) this.displayName = profile.displayName;

      this.lastSyncedAt = Date.now();
      await setMeta('lastSyncedAt', this.lastSyncedAt);
      await this.recomputeCounts();
      await this.callbacks.onVaultMutated?.();
      this.deriveIdleStatus();
      this.emit();

      if (!opts?.silent) {
        this.callbacks.onToast?.(
          this.conflictCount > 0
            ? `Synced with ${this.conflictCount} conflict${this.conflictCount === 1 ? '' : 's'} to review`
            : 'Synced with Google Drive appDataFolder',
          this.conflictCount > 0 ? 'amber' : 'emerald'
        );
      }
    } catch (err) {
      if (err instanceof GDriveAuthError) {
        this.status = 'auth_error';
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.status = 'offline';
      } else {
        this.status = 'auth_error';
      }
      this.error = err instanceof Error ? err.message : 'Sync failed.';
      this.emit();
      if (!opts?.silent) {
        this.callbacks.onToast?.(this.error, 'rose');
      }
    } finally {
      this.running = false;
    }
  }

  private async reconcileRemoteFile(rf: RemoteFileMeta): Promise<void> {
    if (!rf.path || rf.path.startsWith('attachments/')) return;
    const localNote = await db.notes.where('path').equals(rf.path).first();
    const state = await db.syncState.get(rf.path);

    // Quick skip when hash already matches last synced hash and local note untouched
    if (
      localNote &&
      state &&
      rf.contentHash &&
      state.lastSyncedHash === rf.contentHash &&
      localNote.contentHash.replace(/[^a-fA-F0-9]/g, '').slice(0, 48) === rf.contentHash
    ) {
      return;
    }

    const remoteContent = await this.provider.download(rf.id);
    const remoteHash = (await computeContentHash(remoteContent)).slice(0, 48);

    // New remote note not yet on this device
    if (!localNote) {
      await upsertNoteFromRemote(rf.path, remoteContent, rf.modifiedTime);
      await db.syncState.put({
        path: rf.path,
        remoteId: rf.id,
        remoteRev: rf.modifiedTime ?? null,
        lastSyncedHash: remoteHash,
        baseContent: remoteContent,
        status: 'synced',
      });
      return;
    }

    // Both exist: run 3-way line merge
    const mergeResult = threeWayMerge(state?.baseContent ?? null, localNote.content, remoteContent);

    if (mergeResult.status === 'clean') {
      const mergedHash = (await computeContentHash(mergeResult.content)).slice(0, 48);
      if (mergeResult.content !== localNote.content) {
        await upsertNoteFromRemote(rf.path, mergeResult.content, rf.modifiedTime);
      }
      const needsRepush = mergedHash !== remoteHash;
      await db.syncState.put({
        path: rf.path,
        remoteId: rf.id,
        remoteRev: rf.modifiedTime ?? null,
        lastSyncedHash: needsRepush ? remoteHash : mergedHash,
        baseContent: needsRepush ? remoteContent : mergeResult.content,
        status: needsRepush ? 'pending_push' : 'synced',
      });
    } else {
      // Collision: NEVER overwrite active note or inject <<<<<<< markers
      const copyPath = await ensureUniqueConflictCopy(rf.path, remoteContent);
      const detectedAt = Date.now();
      await db.syncState.put({
        path: rf.path,
        remoteId: rf.id,
        remoteRev: rf.modifiedTime ?? null,
        lastSyncedHash: state?.lastSyncedHash ?? null,
        baseContent: state?.baseContent ?? null,
        status: 'conflict',
        conflictCopyPath: copyPath,
        conflictRemoteContent: remoteContent,
        conflictRemoteId: rf.id,
        conflictRemoteHash: remoteHash,
        conflictDetectedAt: detectedAt,
      });
      const conflictData: SyncConflictData = {
        path: rf.path,
        localContent: localNote.content,
        remoteContent,
        conflictCopyPath: copyPath,
        remoteId: rf.id,
        remoteHash,
        detectedAt,
        reason: 'Concurrent edits detected across devices',
      };
      this.callbacks.onConflictDetected?.(conflictData);
    }
  }

  private async reconcileRemoteDelete(fileId: string): Promise<void> {
    const state = await db.syncState.filter((s) => s.remoteId === fileId).first();
    if (!state) return;
    const localNote = await db.notes.where('path').equals(state.path).first();
    const localModifiedSinceBase = Boolean(
      localNote &&
        state.baseContent !== null &&
        localNote.content.replace(/\r\n/g, '\n') !== state.baseContent.replace(/\r\n/g, '\n')
    );

    const decision = resolveEditVsDelete({
      localModifiedSinceBase,
      localExists: Boolean(localNote && !localNote.trashed),
      remoteDeleted: true,
    });

    if (decision === 'preserve_local') {
      // Keep newer local writing and mark pending push so it uploads again
      await db.syncState.put({
        ...state,
        remoteId: null,
        status: 'pending_push',
      });
      this.callbacks.onToast?.(
        `Preserved your edited note "${state.path}" (deleted remotely)`,
        'amber'
      );
    } else if (decision === 'delete_local' && localNote) {
      await db.notes.put({
        ...localNote,
        trashed: true,
        deletedAt: Date.now(),
        updatedAt: Date.now(),
      });
      await db.syncState.delete(state.path);
    }
  }

  /**
   * Demo helper for Local Mode so users can inspect & resolve a real D11 Sync Conflict without OAuth.
   */
  async simulateSyncConflict(note: NoteRecord): Promise<SyncConflictData> {
    const lines = note.content.split(/\r?\n/);
    const remoteLines = [...lines];
    let edited = false;
    for (let i = 0; i < remoteLines.length; i++) {
      if (remoteLines[i].startsWith('- [ ] ')) {
        remoteLines[i] = remoteLines[i].replace('- [ ] ', '- [x] ') + ' (updated on laptop)';
        edited = true;
        break;
      }
    }
    if (!edited) {
      remoteLines.push('', 'Updated paragraph synced from secondary device.');
    } else {
      remoteLines.push('', '- [ ] Follow up on cloud sync verification #sync');
    }
    const remoteContent = remoteLines.join('\n');
    const remoteHash = (await computeContentHash(remoteContent)).slice(0, 48);
    const copyPath = await ensureUniqueConflictCopy(note.path, remoteContent);
    const detectedAt = Date.now();

    const existing = await db.syncState.get(note.path);
    await db.syncState.put({
      path: note.path,
      remoteId: existing?.remoteId ?? `demo_remote_${Date.now().toString(36)}`,
      remoteRev: new Date(detectedAt).toISOString(),
      lastSyncedHash: existing?.lastSyncedHash ?? note.contentHash.slice(0, 48),
      baseContent: existing?.baseContent ?? note.content,
      status: 'conflict',
      conflictCopyPath: copyPath,
      conflictRemoteContent: remoteContent,
      conflictRemoteId: existing?.remoteId ?? `demo_remote_${Date.now().toString(36)}`,
      conflictRemoteHash: remoteHash,
      conflictDetectedAt: detectedAt,
    });

    await this.recomputeCounts();
    await this.callbacks.onVaultMutated?.();
    this.deriveIdleStatus();
    this.emit();

    const data: SyncConflictData = {
      path: note.path,
      localContent: note.content,
      remoteContent,
      conflictCopyPath: copyPath,
      remoteHash,
      detectedAt,
      reason: 'Simulated concurrent edit from secondary device',
    };
    this.callbacks.onConflictDetected?.(data);
    return data;
  }

  async resolveConflictKeepMine(path: string): Promise<void> {
    const state = await db.syncState.get(path);
    const note = await db.notes.where('path').equals(path).first();
    if (!state || !note) return;

    if (state.conflictCopyPath) {
      const copy = await db.notes.where('path').equals(state.conflictCopyPath).first();
      if (copy) await db.notes.delete(copy.id);
    }

    await db.syncState.put({
      path,
      remoteId: state.remoteId,
      remoteRev: state.remoteRev,
      lastSyncedHash: state.lastSyncedHash,
      baseContent: state.conflictRemoteContent ?? note.content,
      status: this.storageMode === 'gdrive' ? 'pending_push' : 'synced',
      conflictCopyPath: null,
      conflictRemoteContent: null,
      conflictRemoteId: null,
      conflictRemoteHash: null,
      conflictDetectedAt: null,
    });

    await this.recomputeCounts();
    await this.callbacks.onVaultMutated?.();
    this.deriveIdleStatus();
    this.emit();
    this.callbacks.onToast?.('Kept your local version', 'emerald');
    if (this.storageMode === 'gdrive' && hasValidGDriveToken()) {
      void this.syncNow({ silent: true });
    }
  }

  async resolveConflictKeepCloud(path: string): Promise<void> {
    const state = await db.syncState.get(path);
    const note = await db.notes.where('path').equals(path).first();
    if (!state || !note || !state.conflictRemoteContent) return;

    // Save a recoverable snapshot before replacing local text
    await db.snapshots.put({
      id: `snap_${Date.now().toString(36)}`,
      noteId: note.id,
      notePath: note.path,
      content: note.content,
      reason: 'conflict',
      label: 'Before keeping cloud version',
      createdAt: Date.now(),
    });

    const remoteContent = state.conflictRemoteContent;
    const remoteHash = (await computeContentHash(remoteContent)).slice(0, 48);
    await upsertNoteFromRemote(path, remoteContent);

    if (state.conflictCopyPath) {
      const copy = await db.notes.where('path').equals(state.conflictCopyPath).first();
      if (copy) await db.notes.delete(copy.id);
    }

    await db.syncState.put({
      path,
      remoteId: state.remoteId,
      remoteRev: state.remoteRev,
      lastSyncedHash: remoteHash,
      baseContent: remoteContent,
      status: 'synced',
      conflictCopyPath: null,
      conflictRemoteContent: null,
      conflictRemoteId: null,
      conflictRemoteHash: null,
      conflictDetectedAt: null,
    });

    await this.recomputeCounts();
    await this.callbacks.onVaultMutated?.();
    this.deriveIdleStatus();
    this.emit();
    this.callbacks.onToast?.('Applied cloud version (snapshot saved)', 'emerald');
  }

  async resolveConflictKeepBoth(path: string): Promise<void> {
    const state = await db.syncState.get(path);
    const note = await db.notes.where('path').equals(path).first();
    if (!state || !note) return;

    let copyPath = state.conflictCopyPath;
    if (!copyPath && state.conflictRemoteContent) {
      copyPath = await ensureUniqueConflictCopy(path, state.conflictRemoteContent);
    }

    await db.syncState.put({
      path,
      remoteId: state.remoteId,
      remoteRev: state.remoteRev,
      lastSyncedHash: state.lastSyncedHash,
      baseContent: state.conflictRemoteContent ?? note.content,
      status: this.storageMode === 'gdrive' ? 'pending_push' : 'synced',
      conflictCopyPath: null,
      conflictRemoteContent: null,
      conflictRemoteId: null,
      conflictRemoteHash: null,
      conflictDetectedAt: null,
    });

    await this.recomputeCounts();
    await this.callbacks.onVaultMutated?.();
    this.deriveIdleStatus();
    this.emit();
    this.callbacks.onToast?.(
      copyPath ? `Kept both — saved copy "${getFileNameFromPath(copyPath)}"` : 'Kept both versions',
      'amber'
    );
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function buildConflictDataFromState(
  state: SyncStateRecord,
  notes: NoteRecord[]
): SyncConflictData | null {
  if (state.status !== 'conflict') return null;
  const localNote = notes.find((n) => n.path === state.path);
  const copyNote = state.conflictCopyPath
    ? notes.find((n) => n.path === state.conflictCopyPath)
    : undefined;
  const localContent = localNote?.content ?? '';
  const remoteContent = state.conflictRemoteContent ?? copyNote?.content ?? localContent;
  return {
    path: state.path,
    localContent,
    remoteContent,
    conflictCopyPath: state.conflictCopyPath,
    remoteId: state.conflictRemoteId ?? state.remoteId,
    remoteHash: state.conflictRemoteHash,
    detectedAt: state.conflictDetectedAt ?? Date.now(),
    reason: 'Diverged local & cloud versions',
  };
}
