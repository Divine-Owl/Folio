import Dexie, { Table } from 'dexie';
import {
  AttachmentRecord,
  McpLogRecord,
  MetaRecord,
  NoteRecord,
  SnapshotRecord,
  SyncStateRecord,
} from './types';

export class LuminaVaultDB extends Dexie {
  notes!: Table<NoteRecord, string>;
  snapshots!: Table<SnapshotRecord, string>;
  syncState!: Table<SyncStateRecord, string>;
  meta!: Table<MetaRecord, string>;
  mcpLogs!: Table<McpLogRecord, string>;
  attachments!: Table<AttachmentRecord, string>;

  constructor() {
    super('LuminaVaultDB');
    this.version(1).stores({
      notes: 'id, &path, title, pinned, trashed, updatedAt',
      snapshots: 'id, noteId, notePath, reason, createdAt',
      syncState: 'path, status',
      meta: 'key',
      mcpLogs: 'id, timestamp, targetPath, status',
    });
    this.version(2).stores({
      notes: 'id, &path, title, pinned, trashed, updatedAt',
      snapshots: 'id, noteId, notePath, reason, createdAt',
      syncState: 'path, status',
      meta: 'key',
      mcpLogs: 'id, timestamp, targetPath, status',
      attachments: 'id, &path, name, createdAt',
    });
  }
}

export const db = new LuminaVaultDB();
