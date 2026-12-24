import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Columns2,
  Home,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import {
  ActiveView,
  GlobalSyncPillState,
  NoteRecord,
  ThemeMode,
} from '../core/types';

interface TabItem {
  id: string;
  label: string;
  kind: 'note' | 'view';
  noteId?: string;
  view?: ActiveView;
  dirty?: boolean;
}

interface TopChromeProps {
  vaultName: string;
  activeView: ActiveView;
  tabs: TabItem[];
  activeTabId: string | null;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  splitPane: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  syncPillState: GlobalSyncPillState;
  conflictCount: number;
  theme: ThemeMode;
  notesCount: number;
  settingsBadge?: string;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onToggleSplitPane: () => void;
  onToggleTheme: () => void;
  onGoBack: () => void;
  onGoForward: () => void;
  onSelectTab: (tab: TabItem) => void;
  onCloseTab: (tabId: string) => void;
  onNewNote: () => void;
  onOpenQuickSwitcher: () => void;
  onOpenCommandPalette: () => void;
  onOpenSettings: () => void;
  onOpenHome: () => void;
  onOpenTrash: () => void;
  onTriggerSync: () => void;
  onSwitchVaultName: (name: string) => void;
}

export type { TabItem };

export const TopChrome: React.FC<TopChromeProps> = ({
  vaultName,
  activeView,
  tabs,
  activeTabId,
  sidebarOpen,
  inspectorOpen,
  splitPane,
  canGoBack,
  canGoForward,
  syncPillState,
  conflictCount,
  theme,
  notesCount,
  settingsBadge,
  onToggleSidebar,
  onToggleInspector,
  onToggleSplitPane,
  onToggleTheme,
  onGoBack,
  onGoForward,
  onSelectTab,
  onCloseTab,
  onNewNote,
  onOpenQuickSwitcher,
  onOpenCommandPalette,
  onOpenSettings,
  onOpenHome,
  onOpenTrash,
  onTriggerSync,
  onSwitchVaultName,
}) => {
  const [vaultOpen, setVaultOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setVaultOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const syncDotClass =
    syncPillState === 'conflict'
      ? 'bg-solar-amber'
      : syncPillState === 'auth_error' || syncPillState === 'auth_expired'
      ? 'bg-rose-magenta'
      : syncPillState === 'offline'
      ? 'bg-light-on-surface-muted'
      : syncPillState === 'local'
      ? 'bg-emerald-vitality'
      : 'bg-emerald-vitality';

  const syncLabel =
    syncPillState === 'syncing'
      ? 'Syncing'
      : syncPillState === 'offline'
      ? 'Offline'
      : syncPillState === 'local'
      ? 'Local Only'
      : syncPillState === 'conflict'
      ? `Conflict · ${conflictCount}`
      : syncPillState === 'auth_error' || syncPillState === 'auth_expired'
      ? 'Auth Error'
      : 'Synced';

  const showEditorChrome = activeView !== 'home' && activeView !== 'settings' && activeView !== 'trash';

  return (
    <header className="flex items-center justify-between gap-3 px-4 pt-3 pb-1 shrink-0 min-h-[52px]">
      {/* Left zone: Vault pill + Sidebar toggle + History */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setVaultOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full bg-white/85 dark:bg-[#16171B] px-4 py-2 shadow-[0_4px_16px_rgba(18,18,20,0.04)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] border border-white/85 dark:border-white/[0.06] hover:bg-white dark:hover:bg-[#1E2025] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-vitality shrink-0" />
            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              {vaultName}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
          </button>

          {vaultOpen && (
            <div className="absolute left-0 top-12 z-50 w-56 frosted-pill rounded-[20px] p-2 border border-white/90 dark:border-white/[0.08] shadow-[0_18px_42px_rgba(18,18,20,0.12)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)] flex flex-col gap-1">
              <div className="px-3 py-1.5 text-[11px] font-medium text-[#6C6C72] dark:text-[#9B9CA3]">
                Switch Vault ({notesCount} notes)
              </div>
              {['Personal Vault', 'Research Vault', 'Work Studio'].map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    onSwitchVaultName(name);
                    setVaultOpen(false);
                  }}
                  className={`flex items-center justify-between rounded-full px-3 py-1.5 text-[12.5px] text-left transition-colors ${
                    vaultName === name
                      ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                      : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]'
                  }`}
                >
                  <span>{name}</span>
                  {vaultName === name && <span className="w-1.5 h-1.5 rounded-full bg-volt" />}
                </button>
              ))}
              <div className="h-px bg-[#E4E2E4]/70 dark:bg-white/[0.08] my-1" />
              <button
                type="button"
                onClick={() => {
                  onOpenHome();
                  setVaultOpen(false);
                }}
                className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
              >
                <Home className="w-3.5 h-3.5" strokeWidth={1.5} />
                Vault Home
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenTrash();
                  setVaultOpen(false);
                }}
                className="flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
              >
                Trash &amp; Version History
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenCommandPalette();
                  setVaultOpen(false);
                }}
                className="flex items-center justify-between rounded-full px-3 py-1.5 text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
              >
                <span>Command Palette</span>
                <span className="font-mono text-[11px]">Ctrl+P</span>
              </button>
            </div>
          )}
        </div>

        {showEditorChrome ? (
          <>
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label="Toggle left sidebar"
              title="Toggle Sidebar"
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                sidebarOpen
                  ? 'bg-white dark:bg-[#16171B] border-white/85 dark:border-white/[0.08] text-[#18181A] dark:text-[#F2F2F4]'
                  : 'bg-white/60 dark:bg-[#16171B]/60 border-white/60 dark:border-white/[0.05] text-[#6C6C72] dark:text-[#9B9CA3]'
              }`}
            >
              <PanelLeft className="w-4 h-4" strokeWidth={1.5} />
            </button>

            <div className="hidden sm:inline-flex items-center gap-0.5 rounded-full bg-white/65 dark:bg-[#16171B]/80 p-1 border border-white/80 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={onGoBack}
                disabled={!canGoBack}
                aria-label="Back"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-white dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4] disabled:opacity-35"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={onGoForward}
                disabled={!canGoForward}
                aria-label="Forward"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-white dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4] disabled:opacity-35"
              >
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </>
        ) : activeView === 'settings' || activeView === 'trash' ? (
          <button
            type="button"
            onClick={onOpenHome}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-[#16171B] px-3.5 py-2 border border-white/85 dark:border-white/[0.06] text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-white dark:hover:bg-[#1E2025] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Back to Workspace</span>
          </button>
        ) : null}
      </div>

      {/* Center zone: Pill-shaped open tabs */}
      {showEditorChrome ? (
        <nav
          aria-label="Open tabs"
          className="hidden lg:flex items-center gap-1 rounded-full bg-[#F6F5F3]/90 dark:bg-[#16171B]/90 p-1 border border-white/80 dark:border-white/[0.06] max-w-[540px] overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => onSelectTab(tab)}
                className={`group inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] shadow-[0_2px_8px_rgba(18,18,20,0.06)]'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
                }`}
              >
                {tab.dirty && (
                  <span className="w-1.5 h-1.5 rounded-full bg-solar-amber shrink-0" />
                )}
                <span className="max-w-[130px] truncate">{tab.label}</span>
                {tabs.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close ${tab.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.id);
                    }}
                    className="text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4] rounded-full"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onNewNote}
            aria-label="New tab"
            title="New Note"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-white dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4] shrink-0"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>

          <span className="w-px h-4 bg-[#E4E2E4] dark:bg-white/[0.1] mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={onToggleSplitPane}
            aria-label="Split pane"
            title="Toggle Split Pane (Ctrl+\)"
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors shrink-0 ${
              splitPane
                ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-white dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </nav>
      ) : activeView === 'settings' || activeView === 'trash' ? (
        <div className="hidden md:flex items-center gap-2">
          <span className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
            Settings
          </span>
          <span className="text-[12px] font-medium text-[#18181A]/75 dark:text-[#F2F2F4]/80 rounded-full bg-white/75 dark:bg-[#16171B] px-3 py-1 border border-white/80 dark:border-white/[0.06]">
            {activeView === 'trash' ? 'Trash & Recovery' : settingsBadge || 'Desktop v2.4'}
          </span>
        </div>
      ) : (
        <div className="hidden md:block" />
      )}

      {/* Right zone: Quick Switcher pill + Sync pill + Inspector + Theme + Settings */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenQuickSwitcher}
          className="frosted-pill inline-flex items-center gap-2.5 rounded-full border border-white/85 dark:border-white/[0.08] px-3.5 py-2 shadow-[0_8px_24px_rgba(18,18,20,0.05)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] hover:bg-white dark:hover:bg-[#1E2025] transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
          <span className="hidden sm:inline text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] pr-2">
            {activeView === 'settings' || activeView === 'trash'
              ? 'Search settings…'
              : 'Search or jump…'}
          </span>
          <span className="hidden sm:inline font-mono text-[11px] rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2 py-0.5 text-[#6C6C72] dark:text-[#9B9CA3]">
            Ctrl+O
          </span>
        </button>

        <button
          type="button"
          onClick={onTriggerSync}
          title="Click to sync local vault state"
          className="frosted-pill inline-flex items-center gap-2 rounded-full border border-white/85 dark:border-white/[0.08] px-3.5 py-2 shadow-[0_8px_24px_rgba(18,18,20,0.04)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] hover:bg-white dark:hover:bg-[#1E2025] transition-colors whitespace-nowrap shrink-0"
        >
          {syncPillState === 'syncing' ? (
            <RefreshCw className="w-3.5 h-3.5 text-emerald-deep dark:text-emerald-mid animate-spin" strokeWidth={1.5} />
          ) : (
            <span className={`w-2 h-2 rounded-full ${syncDotClass}`} />
          )}
          <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
            {syncLabel}
          </span>
        </button>

        {showEditorChrome && (
          <button
            type="button"
            onClick={onToggleInspector}
            aria-label="Toggle right inspector"
            title="Toggle Inspector"
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
              inspectorOpen
                ? 'bg-white dark:bg-[#16171B] border-white/85 dark:border-white/[0.08] text-[#18181A] dark:text-[#F2F2F4]'
                : 'bg-white/60 dark:bg-[#16171B]/60 border-white/60 dark:border-white/[0.05] text-[#6C6C72] dark:text-[#9B9CA3]'
            }`}
          >
            <PanelRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="frosted-pill inline-flex items-center justify-center w-9 h-9 rounded-full border border-white/85 dark:border-white/[0.08] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] transition-colors shrink-0"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Moon className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
          className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors shrink-0 ${
            activeView === 'settings' || activeView === 'trash'
              ? 'bg-[#18181A] text-white border-[#18181A] dark:bg-[#F2F2F4] dark:text-[#0D0E11] dark:border-[#F2F2F4]'
              : 'frosted-pill border-white/85 dark:border-white/[0.08] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
          }`}
        >
          <Settings className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>
    </header>
  );
};

export function noteToTab(note: NoteRecord): TabItem {
  return {
    id: `note:${note.id}`,
    label: note.title,
    kind: 'note',
    noteId: note.id,
  };
}
