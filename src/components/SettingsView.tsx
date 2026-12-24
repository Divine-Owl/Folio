import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Cloud,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  GitMerge,
  HardDrive,
  Info,
  Keyboard,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { formatRelativeTime } from '../core/parser';
import { formatBytes, SyncEngineSnapshot } from '../core/sync/syncEngine';
import {
  EditorMode,
  LineWidthOption,
  McpLogRecord,
  SyncStateRecord,
  ThemePreference,
} from '../core/types';

export type SettingsSection =
  | 'general'
  | 'editor'
  | 'appearance'
  | 'daily'
  | 'sync'
  | 'mcp'
  | 'backup'
  | 'shortcuts';

export type FolderPermission = 'rw' | 'ro' | 'hidden';
type SnippetClient = 'claude' | 'cursor' | 'gemini' | 'custom';

interface PreferencesNavProps {
  activeSection: SettingsSection;
  conflictCount: number;
  pendingMcpCount: number;
  trashedCount: number;
  onSelectSection: (section: SettingsSection) => void;
}

const TOP_ITEMS: Array<{
  id: SettingsSection;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'editor', label: 'Editor', icon: FileText },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'daily', label: 'Daily & Templates', icon: Calendar },
];

const SYSTEM_ITEMS: Array<{
  id: SettingsSection;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'sync', label: 'Sync & Storage', icon: Cloud },
  { id: 'mcp', label: 'Local MCP & Agents', icon: Cpu },
  { id: 'backup', label: 'Trash & Backup', icon: Trash2 },
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
];

export const PreferencesNav: React.FC<PreferencesNavProps> = ({
  activeSection,
  conflictCount,
  pendingMcpCount,
  trashedCount,
  onSelectSection,
}) => {
  const renderBtn = (item: (typeof TOP_ITEMS)[number]) => {
    const Icon = item.icon;
    const active = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectSection(item.id)}
        className={`w-full flex items-center justify-between gap-2 rounded-full px-3.5 py-2 text-left text-[12.5px] font-medium transition-all duration-[140ms] ${
          active
            ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] shadow-sm'
            : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
        }`}
      >
        <span className="inline-flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          <span className="truncate">{item.label}</span>
        </span>
        {item.id === 'sync' && (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              conflictCount > 0 ? 'bg-solar-amber' : 'bg-emerald-vitality'
            }`}
          />
        )}
        {item.id === 'mcp' && (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              pendingMcpCount > 0 ? 'bg-volt ring-1 ring-black/15' : 'bg-rose-magenta'
            }`}
          />
        )}
        {item.id === 'backup' && trashedCount > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums shrink-0 ${
              active
                ? 'bg-white/20 text-white dark:bg-[#0D0E11]/15 dark:text-[#0D0E11]'
                : 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]'
            }`}
          >
            {trashedCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="hidden md:flex w-[236px] shrink-0 self-start bg-white dark:bg-[#16171B] rounded-[26px] p-4 pane-shadow border border-white/80 dark:border-white/[0.06] flex-col gap-1 pane-enter">
      <div className="px-2 pb-1.5">
        <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#6C6C72] dark:text-[#9B9CA3]">
          Preferences
        </span>
      </div>
      <nav aria-label="Preferences sections" className="flex flex-col gap-1">
        {TOP_ITEMS.map(renderBtn)}
        <div className="h-px bg-[#E4E2E4]/65 dark:bg-white/[0.07] my-1.5" />
        {SYSTEM_ITEMS.map(renderBtn)}
      </nav>
    </aside>
  );
};

interface SettingsViewProps {
  vaultName: string;
  userName: string;
  themePreference: ThemePreference;
  dotoCounters: boolean;
  editorMode: EditorMode;
  editorFontSize: number;
  editorLineWidth: LineWidthOption;
  editorSpellCheck: boolean;
  storageMode: 'local' | 'gdrive';
  autoSync: boolean;
  syncInterval: '30s' | '1m' | '5m' | 'manual';
  gdriveClientId: string;
  syncSnapshot: SyncEngineSnapshot;
  lastSyncedAt: number;
  notesCount: number;
  attachmentsCount: number;
  trashedCount: number;
  topLevelFolders: string[];
  syncState: SyncStateRecord[];
  mcpLogs: McpLogRecord[];
  mcpEnabled: boolean;
  mcpToken: string;
  mcpFolderPerms: Record<string, FolderPermission>;
  mcpProposeOnly: boolean;
  mcpAllowSemantic: boolean;
  activeSection?: SettingsSection;
  onChangeSection?: (section: SettingsSection) => void;
  onChangeVaultName: (name: string) => void;
  onChangeUserName: (name: string) => void;
  onChangeThemePreference: (pref: ThemePreference) => void;
  onChangeDotoCounters: (enabled: boolean) => void;
  onChangeEditorMode: (mode: EditorMode) => void;
  onChangeEditorFontSize: (size: number) => void;
  onChangeEditorLineWidth: (width: LineWidthOption) => void;
  onChangeEditorSpellCheck: (enabled: boolean) => void;
  onChangeStorageMode: (mode: 'local' | 'gdrive') => void;
  onChangeAutoSync: (val: boolean) => void;
  onChangeSyncInterval: (val: '30s' | '1m' | '5m' | 'manual') => void;
  onChangeGDriveClientId: (val: string) => void;
  onConnectGDrive: (clientId: string) => void;
  onDisconnectGDrive: () => void;
  onTriggerSync: () => void;
  onResolveSyncConflict: (state: SyncStateRecord) => void;
  onSimulateSyncConflict: () => void;
  onExportZip: () => void;
  onImportFiles: (files: FileList) => void;
  onClearCache: () => void;
  onOpenTrash: () => void;
  onReviewMcpLog: (log: McpLogRecord) => void;
  onSimulateMcpEdit: () => void;
  onOpenNoteByPath: (path: string) => void;
  onChangeMcpEnabled: (enabled: boolean) => void;
  onRegenerateMcpToken: (token: string) => void;
  onChangeMcpFolderPerms: (perms: Record<string, FolderPermission>) => void;
  onChangeMcpProposeOnly: (val: boolean) => void;
  onChangeMcpAllowSemantic: (val: boolean) => void;
}

const MCP_ENDPOINT = 'http://127.0.0.1:41234/mcp';

function generateLocalDemoToken(): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  }
  const suffix = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `mcp_live_${suffix}`;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  vaultName,
  userName,
  themePreference,
  dotoCounters,
  editorMode,
  editorFontSize,
  editorLineWidth,
  editorSpellCheck,
  storageMode,
  autoSync,
  syncInterval,
  gdriveClientId,
  syncSnapshot,
  lastSyncedAt,
  notesCount,
  attachmentsCount,
  trashedCount,
  topLevelFolders,
  syncState,
  mcpLogs,
  mcpEnabled,
  mcpToken,
  mcpFolderPerms,
  mcpProposeOnly,
  mcpAllowSemantic,
  activeSection,
  onChangeSection,
  onChangeVaultName,
  onChangeUserName,
  onChangeThemePreference,
  onChangeDotoCounters,
  onChangeEditorMode,
  onChangeEditorFontSize,
  onChangeEditorLineWidth,
  onChangeEditorSpellCheck,
  onChangeStorageMode,
  onChangeAutoSync,
  onChangeSyncInterval,
  onChangeGDriveClientId,
  onConnectGDrive,
  onDisconnectGDrive,
  onTriggerSync,
  onResolveSyncConflict,
  onSimulateSyncConflict,
  onExportZip,
  onImportFiles,
  onClearCache,
  onOpenTrash,
  onReviewMcpLog,
  onSimulateMcpEdit,
  onOpenNoteByPath,
  onChangeMcpEnabled,
  onRegenerateMcpToken,
  onChangeMcpFolderPerms,
  onChangeMcpProposeOnly,
  onChangeMcpAllowSemantic,
}) => {
  const [internalSection, setInternalSection] = useState<SettingsSection>('sync');
  const section = activeSection ?? internalSection;
  const setSection = (next: SettingsSection) => {
    setInternalSection(next);
    onChangeSection?.(next);
  };

  // D9 state
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmRegenToken, setConfirmRegenToken] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [showClientId, setShowClientId] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  // D10 Local MCP Bridge UI state
  const [revealToken, setRevealToken] = useState(false);
  const [snippetClient, setSnippetClient] = useState<SnippetClient>('claude');
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);

  useEffect(() => {
    if (!confirmClear && !confirmDisconnect && !confirmRegenToken) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmClear(false);
        setConfirmDisconnect(false);
        setConfirmRegenToken(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmClear, confirmDisconnect, confirmRegenToken]);

  const orderedFolders = Array.from(
    new Set([
      'Projects/',
      'Daily/',
      'Meetings/',
      'Knowledge/',
      'Private/',
      'Templates/',
      ...topLevelFolders.map((f) => (f.endsWith('/') ? f : `${f}/`)),
    ])
  );

  const conflicts = syncState.filter((s) => s.status === 'conflict');
  const pendingPush = syncState.filter((s) => s.status === 'pending_push');
  const pendingMcp = mcpLogs.filter((l) => l.status === 'pending');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const usageBytes = syncSnapshot.quota?.usageBytes ?? 0;
  const limitBytes = syncSnapshot.quota?.limitBytes ?? null;
  const quotaPct =
    limitBytes && limitBytes > 0 ? Math.min(100, Math.round((usageBytes / limitBytes) * 100)) : 0;

  const isSyncing = syncSnapshot.status === 'syncing';
  const isConnected = syncSnapshot.isConnected;
  const avatarInitials = (syncSnapshot.displayName || userName || 'A')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const maskedToken = revealToken
    ? mcpToken
    : `${mcpToken.slice(0, 9)}••${mcpToken.slice(-4)}`;

  const slugName = vaultName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'personal-vault';
  const buildConfigSnippet = (tokenValue: string) =>
    snippetClient === 'cursor'
      ? JSON.stringify(
          {
            mcp: {
              servers: {
                [slugName]: {
                  url: MCP_ENDPOINT,
                  headers: { Authorization: `Bearer ${tokenValue}` },
                },
              },
            },
          },
          null,
          2
        )
      : snippetClient === 'gemini'
      ? JSON.stringify(
          {
            mcpServers: {
              [slugName]: {
                httpUrl: MCP_ENDPOINT,
                headers: { Authorization: `Bearer ${tokenValue}` },
                trust: false,
              },
            },
          },
          null,
          2
        )
      : snippetClient === 'custom'
      ? JSON.stringify(
          {
            endpoint: MCP_ENDPOINT,
            transport: 'streamable-http',
            authorization: `Bearer ${tokenValue}`,
            loopbackOnly: true,
          },
          null,
          2
        )
      : JSON.stringify(
          {
            mcpServers: {
              [slugName]: {
                url: MCP_ENDPOINT,
                headers: { Authorization: `Bearer ${tokenValue}` },
              },
            },
          },
          null,
          2
        );

  const configSnippetDisplay = buildConfigSnippet(maskedToken);
  const configSnippetRaw = buildConfigSnippet(mcpToken);

  const uniqueAgentsCount = Math.max(
    1,
    new Set(mcpLogs.map((l) => l.agentName)).size
  );

  return (
    <div className="flex-1 min-w-0 h-full flex gap-4 overflow-hidden">
      <PreferencesNav
        activeSection={section}
        conflictCount={conflicts.length}
        pendingMcpCount={pendingMcp.length}
        trashedCount={trashedCount}
        onSelectSection={(sec) => {
          if (sec === 'backup') {
            onOpenTrash();
          } else {
            setSection(sec);
          }
        }}
      />

      {/* Right Content Bento */}
      <div className="flex-1 min-w-0 h-full overflow-y-auto pr-1 pane-enter">
        <div className="flex flex-col gap-4 pb-8">
          {/* Mobile section pills */}
          <div className="flex md:hidden flex-wrap gap-1.5">
            {[...TOP_ITEMS, ...SYSTEM_ITEMS].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => (item.id === 'backup' ? onOpenTrash() : setSection(item.id))}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium ${
                  section === item.id
                    ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                    : 'bg-white dark:bg-[#16171B] text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* ────────── D9: SYNC & STORAGE ────────── */}
          {section === 'sync' && (
            <>
              {/* 1. Storage Provider Mode Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => onChangeStorageMode('local')}
                  className={`text-left rounded-[26px] p-5 border transition-all pane-shadow flex items-start justify-between gap-4 ${
                    storageMode === 'local'
                      ? 'bg-white dark:bg-[#16171B] border-[#2FB858]/50 ring-1 ring-[#2FB858]/20'
                      : 'bg-white/85 dark:bg-[#16171B]/85 border-white/80 dark:border-white/[0.06] hover:bg-white dark:hover:bg-[#16171B]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] inline-flex items-center justify-center shrink-0">
                        <HardDrive className="w-4 h-4 text-[#18181A] dark:text-[#F2F2F4]" strokeWidth={1.5} />
                      </span>
                      <h3 className="text-[15.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                        Local Only (IndexedDB)
                      </h3>
                    </div>
                    <p className="mt-2 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] leading-relaxed">
                      All Markdown files stay strictly on this device with zero cloud traffic.
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border shrink-0 mt-1 flex items-center justify-center ${
                      storageMode === 'local'
                        ? 'border-[#2FB858] bg-[#2FB858]/15'
                        : 'border-[#E4E2E4] dark:border-white/[0.14]'
                    }`}
                  >
                    {storageMode === 'local' && <span className="w-2.5 h-2.5 rounded-full bg-[#2FB858]" />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeStorageMode('gdrive')}
                  className={`text-left rounded-[26px] p-5 border transition-all pane-shadow flex items-start justify-between gap-4 ${
                    storageMode === 'gdrive'
                      ? 'bg-white dark:bg-[#16171B] border-[#2FB858]/50 ring-1 ring-[#2FB858]/20'
                      : 'bg-white/85 dark:bg-[#16171B]/85 border-white/80 dark:border-white/[0.06] hover:bg-white dark:hover:bg-[#16171B]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-full bg-[#D8E2D8]/65 dark:bg-[#003914] inline-flex items-center justify-center shrink-0">
                        <Cloud className="w-4 h-4 text-[#006E2C] dark:text-[#5DDF7A]" strokeWidth={1.5} />
                      </span>
                      <h3 className="text-[15.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                        Google Drive (appDataFolder)
                      </h3>
                    </div>
                    <p className="mt-2 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] leading-relaxed">
                      Private app folder sync across Desktop and Phone with zero Drive clutter.
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border shrink-0 mt-1 flex items-center justify-center ${
                      storageMode === 'gdrive'
                        ? 'border-[#2FB858] bg-[#2FB858]/15'
                        : 'border-[#E4E2E4] dark:border-white/[0.14]'
                    }`}
                  >
                    {storageMode === 'gdrive' && <span className="w-2.5 h-2.5 rounded-full bg-[#2FB858]" />}
                  </span>
                </button>
              </div>

              {/* 2. Connected Account Emerald Hero Bar */}
              <section className="emerald-hero-wash pane-shadow rounded-[26px] p-5 border border-white/85 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-white dark:bg-[#1E2025] border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4] shrink-0 shadow-sm">
                    {avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                        {isConnected ? syncSnapshot.email || 'Connected Account' : 'Local-First Vault'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium bg-white/85 dark:bg-[#16171B]/85 text-[#005320] dark:text-[#5DDF7A]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            conflicts.length > 0
                              ? 'bg-solar-amber'
                              : syncSnapshot.status === 'auth_error'
                              ? 'bg-rose-magenta'
                              : syncSnapshot.status === 'offline'
                              ? 'bg-[#9A9AA1]'
                              : 'bg-emerald-vitality'
                          }`}
                        />
                        {isSyncing
                          ? 'Syncing…'
                          : conflicts.length > 0
                          ? `Conflict · ${conflicts.length}`
                          : syncSnapshot.status === 'auth_error'
                          ? 'Auth Required'
                          : syncSnapshot.status === 'offline'
                          ? 'Offline'
                          : `${isConnected ? 'Synced' : 'Saved'} · ${formatRelativeTime(lastSyncedAt)}`}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] mt-0.5 truncate">
                      {isConnected
                        ? 'Connected to hidden Google Drive appDataFolder'
                        : `${notesCount} notes & ${attachmentsCount} attachments stored in IndexedDB`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex flex-col gap-1.5 min-w-[140px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-kpi text-[24px] leading-none font-bold text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                        {isConnected && syncSnapshot.quota ? formatBytes(usageBytes) : notesCount}
                      </span>
                      <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                        {isConnected && syncSnapshot.quota
                          ? limitBytes
                            ? `of ${formatBytes(limitBytes)}`
                            : 'used'
                          : 'notes'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/80 dark:bg-[#1E2025] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2FB858] transition-all duration-300"
                        style={{ width: isConnected ? `${Math.max(4, quotaPct)}%` : '28%' }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onTriggerSync}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#1E2025] border border-black/[0.06] dark:border-white/[0.1] px-4 py-2 text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#F6F5F3] dark:hover:bg-[#262930] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                      strokeWidth={1.6}
                    />
                    <span>{isSyncing ? 'Syncing…' : 'Sync Now'}</span>
                  </button>

                  {isConnected && (
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(true)}
                      className="text-[12.5px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] inline-flex items-center gap-1"
                    >
                      <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Disconnect
                    </button>
                  )}
                </div>

                {syncSnapshot.error && (
                  <div className="w-full rounded-[14px] bg-[#FFC2D6]/55 dark:bg-[#90003D]/40 border border-[#FF2E78]/20 px-4 py-2 text-[12.5px] text-[#90003D] dark:text-[#FFC2D6]">
                    {syncSnapshot.error}
                  </div>
                )}
              </section>

              {/* 3. Sync Configuration + Conflicts (2-col grid matching D9) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <section className="lg:col-span-7 bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-[20px] font-normal tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                      Sync Configuration
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-1 text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-vitality shrink-0" strokeWidth={1.6} />
                      <span>Flat path sync · Hidden appDataFolder</span>
                    </span>
                  </div>

                  {/* Google OAuth Client ID */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] inline-flex items-center gap-1">
                        Google OAuth Client ID
                        <Info className="w-3.5 h-3.5 opacity-60" strokeWidth={1.5} />
                      </span>
                      <span className="text-[11px] text-[#006E2C] dark:text-[#5DDF7A]">
                        Token stays in memory only
                      </span>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-4 py-2">
                        <input
                          type={showClientId ? 'text' : 'password'}
                          value={gdriveClientId}
                          onChange={(e) => onChangeGDriveClientId(e.target.value)}
                          placeholder="1234567890-abcdef.apps.googleusercontent.com"
                          aria-label="Google OAuth Client ID"
                          className="w-full bg-transparent font-mono text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowClientId((v) => !v)}
                          aria-label={showClientId ? 'Hide Client ID' : 'Show Client ID'}
                          className="text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] shrink-0"
                        >
                          {showClientId ? (
                            <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                          ) : (
                            <Eye className="w-4 h-4" strokeWidth={1.5} />
                          )}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onConnectGDrive(gdriveClientId)}
                        disabled={!gdriveClientId.trim() || isSyncing}
                        className="px-4 py-2 rounded-full text-[12.5px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] hover:opacity-90 disabled:opacity-40 shrink-0"
                      >
                        {isConnected ? 'Reconnect' : 'Connect'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-full bg-[#F6F5F3]/80 dark:bg-[#1E2025]/80 px-3.5 py-1.5 text-[11px] text-[#6C6C72] dark:text-[#9B9CA3]">
                      <code className="font-mono truncate">Origin: {origin}</code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(origin).catch(() => {});
                          setCopiedOrigin(true);
                          window.setTimeout(() => setCopiedOrigin(false), 1500);
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[#18181A] dark:text-[#F2F2F4] shrink-0"
                      >
                        {copiedOrigin ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-vitality" strokeWidth={2.2} />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" strokeWidth={1.5} />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Auto-sync + Poll interval row matching D9 */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-black/[0.05] dark:border-white/[0.06]">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoSync}
                        aria-label="Background auto-sync"
                        onClick={() => onChangeAutoSync(!autoSync)}
                        className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                          autoSync
                            ? 'bg-emerald-vitality justify-end'
                            : 'bg-[#E4E2E4] dark:bg-[#303032] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                      </button>
                      <div>
                        <div className="text-[13px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                          Auto-sync
                        </div>
                        <div className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                          Background delta push · {pendingPush.length} queued
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025]">
                      {(['30s', '1m', '5m', 'manual'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onChangeSyncInterval(opt)}
                          className={`px-3 py-1 rounded-full text-[11.5px] font-medium capitalize transition-colors ${
                            syncInterval === opt
                              ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                              : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Conflicts Card */}
                <section className="lg:col-span-5 bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h2 className="text-[20px] font-normal tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                          Conflicts
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFAC52]/30 text-[#783200] dark:bg-[#783200]/45 dark:text-[#FFB690] px-2.5 py-0.5 text-[11px] font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-solar-amber" />
                          {conflicts.length} Unresolved
                        </span>
                      </div>
                      <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                        {conflicts.length > 0 ? 'Needs review' : 'All clean'}
                      </span>
                    </div>

                    {conflicts.length === 0 ? (
                      <div className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 flex items-center justify-between gap-3">
                        <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                          No unresolved sync conflicts.
                        </span>
                        {storageMode === 'local' && (
                          <button
                            type="button"
                            onClick={onSimulateSyncConflict}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium bg-white dark:bg-[#16171B] text-[#18181A] dark:text-[#F2F2F4] shadow-sm shrink-0"
                          >
                            <GitMerge className="w-3.5 h-3.5" strokeWidth={1.5} />
                            Simulate Conflict (Demo)
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {conflicts.map((c) => (
                          <div
                            key={c.path}
                            className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span className="w-2 h-2 rounded-full bg-solar-amber mt-1.5 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-[13.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                                  {c.path}
                                </div>
                                <div className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                                  {c.conflictCopyPath
                                    ? `Saved copy: ${c.conflictCopyPath}`
                                    : 'Diverged offline edits · Safe side-by-side diff'}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onResolveSyncConflict(c)}
                              className="px-4 py-1.5 rounded-full text-[12px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] shrink-0"
                            >
                              Resolve
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] leading-relaxed">
                    Automatic merges pause when the same paragraph changes on two devices offline.
                  </p>
                </section>
              </div>

              {/* 4. Data Safety & Portability Card */}
              <section className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 flex flex-wrap items-center justify-between gap-5">
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  {/* Stacked paper-sheet graphic with emerald bar */}
                  <div className="relative w-14 h-16 shrink-0" aria-hidden="true">
                    <div className="absolute inset-x-1 top-2 bottom-0 rounded-[12px] bg-[#E8E6E3] dark:bg-[#26282E] rotate-[-5deg]" />
                    <div className="absolute inset-x-0.5 top-1 bottom-1 rounded-[12px] bg-[#F6F5F3] dark:bg-[#1E2025] rotate-[3deg]" />
                    <div className="relative w-full h-full rounded-[12px] bg-white dark:bg-[#16171B] border border-black/[0.07] dark:border-white/[0.1] shadow-sm p-2.5 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <span className="block h-1 w-full rounded-full bg-[#E4E2E4] dark:bg-white/15" />
                        <span className="block h-1 w-3/4 rounded-full bg-[#E4E2E4] dark:bg-white/15" />
                        <span className="block h-1 w-5/6 rounded-full bg-[#E4E2E4] dark:bg-white/15" />
                      </div>
                      <span className="block h-1.5 w-6 rounded-full bg-emerald-vitality" />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[18px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                        Data Safety &amp; Portability
                      </h2>
                      <span className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-0.5 text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                        {notesCount} notes · {attachmentsCount} attachments
                      </span>
                    </div>
                    <p className="text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] mt-1">
                      Export your entire Markdown vault, frontmatter, and embedded assets as a portable archive anytime.
                    </p>
                  </div>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept=".md,.markdown,.txt,.zip,image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) onImportFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={folderRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) onImportFiles(e.target.files);
                    e.target.value = '';
                  }}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onExportZip}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] hover:opacity-90"
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Export Vault as ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => folderRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                  >
                    <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Import Folder
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-rose-deep dark:hover:text-rose-mist"
                  >
                    Clear Local Cache
                  </button>
                </div>
              </section>
            </>
          )}

          {/* ────────── D10: LOCAL MCP & AI AGENTS (LIGHT & DARK) ────────── */}
          {section === 'mcp' && (
            <>
              {/* 1. Rose-Magenta Live MCP Bridge Hero Card */}
              <section className="rose-pulse-hero relative overflow-hidden rounded-[28px] p-6 pane-shadow border border-white/85 dark:border-white/[0.06] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    {/* Concentric Ripple Rings + Acid-Volt Dot */}
                    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center" aria-hidden="true">
                      <span className="mcp-ripple absolute w-16 h-16 rounded-full border border-rose-magenta/30" />
                      <span className="absolute w-11 h-11 rounded-full border border-rose-magenta/45" />
                      <span className="absolute w-7 h-7 rounded-full bg-rose-magenta/20" />
                      <span
                        className={`relative w-3.5 h-3.5 rounded-full shadow-sm ${
                          mcpEnabled ? 'bg-volt' : 'bg-[#9A9AA1]'
                        }`}
                      />
                    </div>

                    <div className="min-w-0 flex flex-col gap-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="text-[26px] sm:text-[28px] font-normal tracking-[-0.7px] text-[#18181A] dark:text-[#F2F2F4]">
                          Local MCP Bridge
                        </h1>
                        <span className="frosted-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 border border-white/90 dark:border-white/[0.1] text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              mcpEnabled ? 'bg-volt ring-2 ring-rose-magenta/30' : 'bg-[#9A9AA1]'
                            }`}
                          />
                          {mcpEnabled
                            ? 'Connected · 127.0.0.1:41234'
                            : 'Companion Offline — Ready for Export'}
                        </span>
                      </div>
                      <p className="text-[13.5px] text-[#18181A]/80 dark:text-[#F2F2F4]/75">
                        Exposes scoped vault read, search, and diff-gated write tools to local AI coding &amp; desktop agents.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 shrink-0">
                    <div className="flex flex-col items-end">
                      <span className="font-kpi text-[28px] leading-none font-bold text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                        {uniqueAgentsCount}
                      </span>
                      <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                        Active agents
                      </span>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={mcpEnabled}
                      aria-label="Toggle MCP Bridge"
                      onClick={() => onChangeMcpEnabled(!mcpEnabled)}
                      className={`w-12 h-7 rounded-full p-1 flex items-center shadow-sm transition-colors ${
                        mcpEnabled
                          ? 'bg-[#18181A] dark:bg-[#303032] justify-end'
                          : 'bg-[#E4E2E4] dark:bg-[#1E2025] justify-start'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full transition-colors ${
                          mcpEnabled ? 'bg-volt' : 'bg-white dark:bg-[#65666D]'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <p className="text-[12px] text-[#18181A]/70 dark:text-[#F2F2F4]/65 border-t border-[#18181A]/10 dark:border-white/10 pt-2.5">
                  This browser PWA pairs with a lightweight Windows companion MCP bridge (
                  <code className="font-mono text-[11.5px]">stdio</code> /{' '}
                  <code className="font-mono text-[11.5px]">Streamable HTTP</code>) accessing the same Google Drive{' '}
                  <code className="font-mono text-[11.5px]">appDataFolder</code>.
                </p>
              </section>

              {/* 2. Connection Details + Folder Permissions & Agent Safety */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Connection Details & Quick Connect (7 cols) */}
                <section className="lg:col-span-7 bg-white dark:bg-[#16171B] rounded-[26px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[20px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                      Connection Details &amp; Quick Connect
                    </h2>
                    <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                      Loopback only
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">Endpoint URL</span>
                      <div className="flex items-center justify-between gap-2 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3.5 py-2">
                        <span className="font-mono text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] truncate">
                          {MCP_ENDPOINT}
                        </span>
                        <button
                          type="button"
                          aria-label="Copy endpoint"
                          onClick={() => {
                            navigator.clipboard?.writeText(MCP_ENDPOINT).catch(() => {});
                            setCopiedEndpoint(true);
                            window.setTimeout(() => setCopiedEndpoint(false), 1400);
                          }}
                          className="w-7 h-7 rounded-full hover:bg-white dark:hover:bg-[#303032] flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] shrink-0"
                        >
                          {copiedEndpoint ? (
                            <Check className="w-3.5 h-3.5 text-emerald-vitality" strokeWidth={2} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                        Bearer Token
                      </span>
                      <div className="flex items-center justify-between gap-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-2 min-w-0">
                        <span className="font-mono text-[12px] text-[#18181A] dark:text-[#F2F2F4] truncate min-w-0">
                          {maskedToken}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setRevealToken((v) => !v)}
                            className="rounded-full bg-white dark:bg-[#303032] px-2 py-0.5 text-[11px] font-medium text-[#6C6C72] dark:text-[#F2F2F4] hover:text-[#18181A]"
                          >
                            {revealToken ? 'Hide' : 'Reveal'}
                          </button>
                          <button
                            type="button"
                            aria-label="Copy token"
                            onClick={() => {
                              navigator.clipboard?.writeText(mcpToken).catch(() => {});
                              setCopiedToken(true);
                              window.setTimeout(() => setCopiedToken(false), 1400);
                            }}
                            className="rounded-full bg-white dark:bg-[#303032] px-2 py-0.5 text-[11px] font-medium text-[#6C6C72] dark:text-[#F2F2F4] hover:text-[#18181A]"
                          >
                            {copiedToken ? 'Copied' : 'Copy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRegenToken(true)}
                            className="rounded-full bg-white dark:bg-[#303032] px-2 py-0.5 text-[11px] font-medium text-[#6C6C72] dark:text-[#F2F2F4] hover:text-[#18181A]"
                          >
                            Regenerate
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tabbed Snippet Selector */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] p-1">
                      {(
                        [
                          ['claude', 'Claude Desktop'],
                          ['cursor', 'Cursor'],
                          ['gemini', 'Gemini CLI'],
                          ['custom', 'Custom MCP'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSnippetClient(id)}
                          className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                            snippetClient === id
                              ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                              : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(configSnippetRaw).catch(() => {});
                        setCopiedConfig(true);
                        window.setTimeout(() => setCopiedConfig(false), 1500);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] px-3.5 py-1.5 text-[12px] font-medium hover:opacity-90 shrink-0"
                    >
                      {copiedConfig ? (
                        <>
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                          Copy Config JSON
                        </>
                      )}
                    </button>
                  </div>

                  <div className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 flex-1">
                    <pre className="font-mono text-[12.5px] leading-relaxed text-[#18181A] dark:text-[#F2F2F4] overflow-x-auto">
                      {configSnippetDisplay}
                    </pre>
                  </div>
                </section>

                {/* Folder Permissions + Agent Safety (5 cols) */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                  <section className="bg-white dark:bg-[#16171B] rounded-[26px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col gap-3">
                    <h2 className="text-[20px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                      Folder Permissions
                    </h2>

                    <div className="flex flex-col gap-1.5">
                      {orderedFolders.map((folder) => {
                        const perm: FolderPermission =
                          mcpFolderPerms[folder] ??
                          (folder === 'Private/' ? 'hidden' : 'rw');
                        return (
                          <div key={folder} className="flex items-center justify-between gap-2 py-1">
                            <span className="font-mono text-[12px] text-[#18181A] dark:text-[#F2F2F4] truncate">
                              {folder}
                            </span>
                            <div className="inline-flex items-center gap-0.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] p-0.5 shrink-0">
                              {(
                                [
                                  ['rw', 'Read & Write'],
                                  ['ro', 'Read Only'],
                                  ['hidden', 'Hidden'],
                                ] as const
                              ).map(([id, label]) => {
                                const active = perm === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() =>
                                      onChangeMcpFolderPerms({
                                        ...mcpFolderPerms,
                                        [folder]: id,
                                      })
                                    }
                                    className={`rounded-full px-2 py-1 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                                      active && id === 'hidden'
                                        ? 'bg-rose-mist text-rose-deep dark:bg-rose-deep/80 dark:text-white shadow-sm'
                                        : active
                                        ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                                        : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className="bg-white dark:bg-[#16171B] rounded-[26px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col gap-3 flex-1 justify-center">
                    <h2 className="text-[20px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                      Agent Safety
                    </h2>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] text-[#18181A] dark:text-[#F2F2F4]">
                        Propose-only mode (require approval before applying edits)
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mcpProposeOnly}
                        aria-label="Propose-only mode"
                        onClick={() => onChangeMcpProposeOnly(!mcpProposeOnly)}
                        className={`w-10 h-6 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
                          mcpProposeOnly
                            ? 'bg-emerald-vitality justify-end'
                            : 'bg-[#E4E2E4] dark:bg-[#303032] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] text-[#18181A] dark:text-[#F2F2F4]">
                        Send agent deletions to Trash
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-mist/70 dark:bg-emerald-deep/45 px-2.5 py-1 text-[11px] font-medium text-emerald-deep dark:text-emerald-mid shrink-0">
                        <Lock className="w-3 h-3" strokeWidth={1.75} />
                        Locked ON
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] text-[#18181A] dark:text-[#F2F2F4]">
                        Allow semantic search
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={mcpAllowSemantic}
                        aria-label="Allow semantic search"
                        onClick={() => onChangeMcpAllowSemantic(!mcpAllowSemantic)}
                        className={`w-10 h-6 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
                          mcpAllowSemantic
                            ? 'bg-emerald-vitality justify-end'
                            : 'bg-[#E4E2E4] dark:bg-[#303032] justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                      </button>
                    </div>
                  </section>
                </div>
              </div>

              {/* 3. Agent Activity & Pending Edits Card */}
              <section className="bg-white dark:bg-[#16171B] rounded-[26px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[20px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                    Agent Activity &amp; Pending Edits
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-solar-glow/30 dark:bg-solar-deep/45 px-3 py-1 text-[11.5px] font-medium text-solar-deep dark:text-[#FFB690]">
                      {pendingMcp.length} Pending Review
                    </span>
                    <button
                      type="button"
                      onClick={onSimulateMcpEdit}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] px-3.5 py-1.5 text-[12px] font-medium hover:opacity-90"
                    >
                      <Sparkles className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Simulate Agent Edit
                    </button>
                  </div>
                </div>

                {mcpLogs.length === 0 ? (
                  <div className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] py-8 text-center text-[13px] text-[#6C6C72] dark:text-[#9B9CA3]">
                    No agent activity recorded yet. Click Simulate Agent Edit to test diff review &amp; snapshots.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {mcpLogs.map((log) => {
                      const isPending = log.status === 'pending';
                      const isApplied = log.status === 'applied';
                      const statusLabel = isPending
                        ? 'Pending Review'
                        : isApplied
                        ? 'Applied'
                        : 'Rejected';
                      const statusClasses = isPending
                        ? 'bg-solar-glow/35 text-solar-deep dark:bg-solar-deep/45 dark:text-[#FFB690]'
                        : isApplied
                        ? 'bg-emerald-mist/75 text-emerald-deep dark:bg-emerald-deep/45 dark:text-emerald-mid'
                        : 'bg-[#E4E2E4]/70 text-[#6C6C72] dark:bg-[#303032] dark:text-[#9B9CA3]';

                      return (
                        <div
                          key={log.id}
                          className={`rounded-[16px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                            isPending
                              ? 'bg-rose-mist/30 dark:bg-rose-deep/20 border border-rose-mid/25'
                              : 'bg-[#F6F5F3] dark:bg-[#1E2025]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                            <span className="rounded-full bg-white dark:bg-[#16171B] px-2.5 py-0.5 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] border border-black/[0.05] dark:border-white/[0.08] shrink-0">
                              {log.agentName}
                            </span>
                            <span className="rounded-full bg-[#18181A]/[0.06] dark:bg-white/[0.08] px-2 py-0.5 font-mono text-[11px] text-[#18181A] dark:text-[#F2F2F4] shrink-0">
                              {log.tool}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenNoteByPath(log.targetPath)}
                              className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:underline truncate"
                            >
                              {log.targetPath}
                            </button>
                            <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                              · {log.reason}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                              {formatRelativeTime(log.timestamp)}
                            </span>
                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusClasses}`}>
                              {statusLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() => onReviewMcpLog(log)}
                              className={`rounded-full px-3.5 py-1 text-[12px] font-medium ${
                                isPending
                                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                                  : 'bg-white dark:bg-[#16171B] text-[#18181A] dark:text-[#F2F2F4] border border-black/[0.06] dark:border-white/[0.08]'
                              }`}
                            >
                              {isPending ? 'Review Diff' : 'View Diff'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {section === 'general' && (
            <div className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 space-y-5">
              <h1 className="text-[22px] font-normal text-[#18181A] dark:text-[#F2F2F4]">
                General
              </h1>
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-[#6C6C72] dark:text-[#9B9CA3]">
                  Vault Name
                </span>
                <input
                  type="text"
                  value={vaultName}
                  onChange={(e) => onChangeVaultName(e.target.value)}
                  className="w-full max-w-[360px] px-4 py-2 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] text-[14px] text-[#18181A] dark:text-[#F2F2F4] outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-[13px] font-medium text-[#6C6C72] dark:text-[#9B9CA3]">
                  Display Name (Dashboard Greeting)
                </span>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => onChangeUserName(e.target.value)}
                  className="w-full max-w-[360px] px-4 py-2 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] text-[14px] text-[#18181A] dark:text-[#F2F2F4] outline-none"
                />
              </label>
            </div>
          )}

          {section === 'editor' && (
            <div className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 space-y-5">
              <h1 className="text-[22px] font-normal text-[#18181A] dark:text-[#F2F2F4]">
                Editor Preferences
              </h1>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Default Mode
                  </div>
                  <div className="text-[12.5px] text-[#9A9AA1]">
                    Switch anytime with Ctrl+E
                  </div>
                </div>
                <div className="inline-flex p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025]">
                  {(['live', 'source', 'read'] as EditorMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChangeEditorMode(m)}
                      className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium capitalize ${
                        editorMode === m
                          ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                          : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/[0.05] dark:border-white/[0.06]">
                <div>
                  <div className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Font Size
                  </div>
                  <div className="text-[12.5px] text-[#9A9AA1]">
                    Comfortable prose reading scale
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={13}
                    max={19}
                    step={1}
                    value={editorFontSize}
                    onChange={(e) => onChangeEditorFontSize(Number(e.target.value))}
                    aria-label="Editor font size"
                    className="w-32 accent-[#18181A] dark:accent-[#F2F2F4]"
                  />
                  <span className="font-mono text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] w-10 text-right tabular-nums">
                    {editorFontSize}px
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/[0.05] dark:border-white/[0.06]">
                <div>
                  <div className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Line Width
                  </div>
                  <div className="text-[12.5px] text-[#9A9AA1]">
                    Max readable measure inside the editor pane
                  </div>
                </div>
                <div className="inline-flex p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025]">
                  {(['standard', 'wide', 'full'] as LineWidthOption[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onChangeEditorLineWidth(w)}
                      className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium capitalize ${
                        editorLineWidth === w
                          ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                          : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-black/[0.05] dark:border-white/[0.06]">
                <div>
                  <div className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Spellcheck
                  </div>
                  <div className="text-[12.5px] text-[#9A9AA1]">
                    Highlight misspellings while writing notes
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editorSpellCheck}
                  aria-label="Toggle spellcheck"
                  onClick={() => onChangeEditorSpellCheck(!editorSpellCheck)}
                  className={`w-10 h-6 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
                    editorSpellCheck
                      ? 'bg-emerald-vitality justify-end'
                      : 'bg-[#E4E2E4] dark:bg-[#303032] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                </button>
              </div>
            </div>
          )}

          {section === 'appearance' && (
            <div className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 space-y-5">
              <h1 className="text-[22px] font-normal text-[#18181A] dark:text-[#F2F2F4]">
                Appearance
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => onChangeThemePreference('light')}
                  className={`p-5 rounded-[22px] border text-left transition-all ${
                    themePreference === 'light'
                      ? 'border-[#2FB858] ring-1 ring-[#2FB858]/30 bg-[#EFEEEC]'
                      : 'border-black/[0.06] dark:border-white/[0.08] bg-[#F6F5F3] dark:bg-[#1E2025]'
                  }`}
                >
                  <Sun className="w-5 h-5 text-[#FF7614]" strokeWidth={1.5} />
                  <div className="mt-2 font-medium text-[#18181A] dark:text-[#F2F2F4]">Light</div>
                  <div className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">Warm Alabaster</div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeThemePreference('dark')}
                  className={`p-5 rounded-[22px] border text-left transition-all ${
                    themePreference === 'dark'
                      ? 'border-[#2FB858] ring-1 ring-[#2FB858]/30 bg-[#0D0E11]'
                      : 'border-black/[0.06] dark:border-white/[0.08] bg-[#16171B]'
                  }`}
                >
                  <Moon className="w-5 h-5 text-[#E2F51B]" strokeWidth={1.5} />
                  <div className="mt-2 font-medium text-[#F2F2F4]">Dark</div>
                  <div className="text-[12px] text-[#9B9CA3]">Obsidian Calm</div>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeThemePreference('system')}
                  className={`p-5 rounded-[22px] border text-left transition-all ${
                    themePreference === 'system'
                      ? 'border-[#2FB858] ring-1 ring-[#2FB858]/30 bg-[#F6F5F3] dark:bg-[#1E2025]'
                      : 'border-black/[0.06] dark:border-white/[0.08] bg-[#F6F5F3] dark:bg-[#1E2025]'
                  }`}
                >
                  <Monitor className="w-5 h-5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
                  <div className="mt-2 font-medium text-[#18181A] dark:text-[#F2F2F4]">System</div>
                  <div className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">Match OS theme</div>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-4 border-t border-black/[0.05] dark:border-white/[0.06]">
                <div>
                  <div className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Dot-Matrix KPI Counters (Doto)
                  </div>
                  <div className="text-[12.5px] text-[#9A9AA1]">
                    Display dashboard, task, and graph counters in Doto font
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={dotoCounters}
                  aria-label="Toggle Doto dot-matrix counters"
                  onClick={() => onChangeDotoCounters(!dotoCounters)}
                  className={`w-10 h-6 rounded-full p-0.5 flex items-center shrink-0 transition-colors ${
                    dotoCounters
                      ? 'bg-emerald-vitality justify-end'
                      : 'bg-[#E4E2E4] dark:bg-[#303032] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                </button>
              </div>
            </div>
          )}

          {section === 'daily' && (
            <div className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 space-y-2">
              <h1 className="text-[22px] font-normal text-[#18181A] dark:text-[#F2F2F4]">
                Daily Notes &amp; Templates
              </h1>
              <p className="text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                New daily notes automatically save inside{' '}
                <code className="font-mono text-[12.5px]">Daily/YYYY-MM-DD.md</code> and pull sections from{' '}
                <code className="font-mono text-[12.5px]">Templates/Daily Note Template.md</code>.
              </p>
            </div>
          )}

          {section === 'shortcuts' && (
            <div className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6">
              <h1 className="text-[22px] font-normal text-[#18181A] dark:text-[#F2F2F4] mb-4">
                Keyboard Shortcuts
              </h1>
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-[13.5px]">
                {[
                  ['Quick Switcher', 'Ctrl+O'],
                  ['Command Palette', 'Ctrl+P'],
                  ['Global Search', 'Ctrl+Shift+F'],
                  ['New Note', 'Ctrl+N'],
                  ['Close Active Tab', 'Ctrl+W'],
                  ['Cycle Live / Source / Read', 'Ctrl+E'],
                  ['Toggle Left Sidebar', 'Ctrl+\\'],
                  ['Toggle Split Pane', 'Ctrl+Shift+\\'],
                  ['Toggle Right Inspector', 'Ctrl+Alt+I'],
                  ["Open Today's Daily Note", 'Ctrl+Alt+D'],
                  ['Open Settings', 'Ctrl+,'],
                  ['Rename Note & Refactor Links', 'F2'],
                  ['Close Modals', 'Esc'],
                ].map(([label, keys]) => (
                  <div key={label} className="flex items-center justify-between py-2.5">
                    <span className="text-[#18181A] dark:text-[#F2F2F4]">{label}</span>
                    <kbd className="px-2.5 py-1 rounded-full text-[11.5px] font-mono bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Disconnect Confirm Dialog */}
      {confirmDisconnect && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-[#18181A]/25 dark:bg-black/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmDisconnect(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Disconnect Google Drive"
            className="frosted-modal pane-shadow w-full max-w-[420px] rounded-[26px] p-6 border border-white/80 dark:border-white/[0.08]"
          >
            <h3 className="text-[18px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Disconnect Google Drive?
            </h3>
            <p className="mt-2 text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
              Your in-memory OAuth token will be revoked and sync will switch to Local Only. All notes remain safe inside IndexedDB.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDisconnect(false)}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDisconnect(false);
                  onDisconnectGDrive();
                }}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]"
              >
                Disconnect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Cache Confirm Dialog */}
      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-[#18181A]/25 dark:bg-black/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmClear(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Clear local cache"
            className="frosted-modal pane-shadow w-full max-w-[420px] rounded-[26px] p-6 border border-white/80 dark:border-white/[0.08]"
          >
            <h3 className="text-[18px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Reset local vault cache?
            </h3>
            <p className="mt-2 text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
              This clears local IndexedDB notes and snapshots and reloads the sample vault. Export a ZIP backup first if you want to keep changes.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  onClearCache();
                }}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#BA1A1A] text-white"
              >
                Clear &amp; Re-seed
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Regenerate Bearer Token Confirm Dialog */}
      {confirmRegenToken && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-[#18181A]/25 dark:bg-black/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmRegenToken(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Regenerate Bearer Token"
            className="frosted-modal pane-shadow w-full max-w-[420px] rounded-[26px] p-6 border border-white/80 dark:border-white/[0.08]"
          >
            <h3 className="text-[18px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Regenerate Bearer Token?
            </h3>
            <p className="mt-2 text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
              Existing local MCP configs using the old token will need to be updated with the newly generated token.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRegenToken(false)}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = generateLocalDemoToken();
                  setConfirmRegenToken(false);
                  onRegenerateMcpToken(next);
                }}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]"
              >
                Regenerate Token
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
