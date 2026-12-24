export type ThemeMode = 'light' | 'dark';

export type ThemePreference = 'light' | 'dark' | 'system';

export type LineWidthOption = 'standard' | 'wide' | 'full';

export type EditorMode = 'live' | 'source' | 'read';

export type SidebarTab = 'files' | 'search' | 'daily' | 'tasks' | 'db' | 'graph';

export type InspectorTab = 'backlinks' | 'outline' | 'graph' | 'agent';

export type ActiveView =
  | 'home'
  | 'editor'
  | 'search'
  | 'daily'
  | 'tasks'
  | 'db'
  | 'graph'
  | 'settings'
  | 'trash';

export type DatabaseViewMode = 'kanban' | 'table' | 'cards';

export type DatabaseFilterOperator = '=' | '!=' | 'contains' | 'not_empty' | 'empty';

export type DatabaseSortKey = 'title' | 'status' | 'priority' | 'due' | 'tasks' | 'updatedAt';

export interface DatabaseFilterRule {
  id: string;
  field: string;
  operator: DatabaseFilterOperator;
  value: string;
}

export interface SavedDatabaseView {
  id: string;
  name: string;
  source: string; // 'all' | 'folder:Projects' | 'tag:work/alpha'
  layout: DatabaseViewMode;
  groupBy: 'status' | 'priority';
  sortKey: DatabaseSortKey;
  sortAsc: boolean;
  filters: DatabaseFilterRule[];
}

export type SyncStatus = 'synced' | 'pending_push' | 'conflict';

export type SyncEngineStatus =
  | 'local'
  | 'synced'
  | 'syncing'
  | 'offline'
  | 'conflict'
  | 'auth_error';

export type GlobalSyncPillState =
  | 'local'
  | 'synced'
  | 'syncing'
  | 'offline'
  | 'conflict'
  | 'auth_error'
  | 'auth_expired';

export interface StorageQuota {
  usageBytes: number;
  limitBytes: number | null;
  usageInDriveBytes?: number | null;
}

export interface SyncConflictData {
  path: string;
  localContent: string;
  remoteContent: string;
  conflictCopyPath?: string | null;
  remoteId?: string | null;
  remoteHash?: string | null;
  detectedAt: number;
  reason?: string;
}

export type PropertyValue = string | number | boolean | string[];

export interface FrontmatterMap {
  [key: string]: PropertyValue;
}

export interface NoteRecord {
  id: string;
  path: string;
  title: string;
  content: string;
  contentHash: string;
  frontmatter: FrontmatterMap;
  tags: string[];
  links: string[];
  wordCount: number;
  pinned: boolean;
  trashed: boolean;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface SnapshotRecord {
  id: string;
  noteId: string;
  notePath: string;
  content: string;
  reason: 'auto' | 'pre-mcp' | 'conflict';
  label?: string;
  createdAt: number;
}

export interface SyncStateRecord {
  path: string;
  remoteId: string | null;
  remoteRev: string | null;
  lastSyncedHash: string | null;
  baseContent: string | null;
  status: SyncStatus;
  conflictCopyPath?: string | null;
  conflictRemoteContent?: string | null;
  conflictRemoteId?: string | null;
  conflictRemoteHash?: string | null;
  conflictDetectedAt?: number | null;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

export interface McpLogRecord {
  id: string;
  timestamp: number;
  agentName: string;
  tool: string;
  targetPath: string;
  status: 'applied' | 'pending' | 'rejected';
  reason: string;
  originalContent: string;
  proposedContent: string;
}

export interface AttachmentRecord {
  id: string;
  name: string;
  path: string;
  mimeType: string;
  dataUrl: string;
  size: number;
  createdAt: number;
}

export interface ParsedTask {
  id: string;
  noteId: string;
  notePath: string;
  noteTitle: string;
  lineIndex: number;
  rawLine: string;
  text: string;
  completed: boolean;
  dueDate: string | null;
  tags: string[];
}

export interface HeadingItem {
  level: number;
  text: string;
  lineIndex: number;
  slug: string;
}

export interface BacklinkMention {
  sourceNote: NoteRecord;
  snippet: string;
  lineIndex: number;
  linked: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'emerald' | 'amber' | 'rose' | 'neutral';
  undoLabel?: string;
  onUndo?: () => Promise<void> | void;
}

export interface DiffRow {
  type: 'equal' | 'add' | 'remove';
  leftLineNo: number | null;
  rightLineNo: number | null;
  leftText: string;
  rightText: string;
}

export interface ContextMenuState {
  x: number;
  y: number;
  note: NoteRecord;
}

export interface VaultSummaryStats {
  totalNotes: number;
  linkedToday: number;
  pendingEdits: number;
  openTasks: number;
  completedTasks: number;
  trashedNotes: number;
  conflictCount: number;
  totalEdges: number;
}
