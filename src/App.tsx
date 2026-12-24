import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandPaletteModal, PaletteMode } from './components/CommandPaletteModal';
import { DatabaseView } from './components/DatabaseView';
import { DiffReviewModal } from './components/DiffReviewModal';
import { EditorPane } from './components/EditorPane';
import { IconRail } from './components/IconRail';
import { KnowledgeGraphView } from './components/KnowledgeGraphView';
import { LeftSidebar } from './components/LeftSidebar';
import { ContextMenu, ToastStack } from './components/Overlays';
import { RightInspector } from './components/RightInspector';
import {
  FolderPermission,
  SettingsSection,
  SettingsView,
} from './components/SettingsView';
import { TasksView } from './components/TasksView';
import { noteToTab, TabItem, TopChrome } from './components/TopChrome';
import { TrashHistoryView } from './components/TrashHistoryView';
import { VaultHome } from './components/VaultHome';
import { db } from './core/db';
import {
  extractTasksFromNote,
  getFolderFromPath,
  getTodayIso,
} from './core/parser';
import { seedDatabaseIfEmpty } from './core/seed';
import { DEFAULT_DATABASE_VIEWS, SAVED_DB_VIEWS_META_KEY } from './core/dbView';
import { renderTemplateBody } from './core/templates';
import {
  buildConflictDataFromState,
  SyncEngine,
  SyncEngineSnapshot,
} from './core/sync/syncEngine';
import {
  ActiveView,
  AttachmentRecord,
  ContextMenuState,
  EditorMode,
  FrontmatterMap,
  GlobalSyncPillState,
  InspectorTab,
  LineWidthOption,
  McpLogRecord,
  NoteRecord,
  ParsedTask,
  SavedDatabaseView,
  SidebarTab,
  SnapshotRecord,
  SyncConflictData,
  SyncStateRecord,
  ThemeMode,
  ThemePreference,
  ToastItem,
} from './core/types';
import {
  appendTaskToNote,
  approveMcpLog,
  clearAndReseedVault,
  createNote,
  deleteNotePermanently,
  duplicateNote,
  emptyTrash,
  ensureDailyNote,
  exportVaultAsZip,
  getMeta,
  importMarkdownFiles,
  linkUnlinkedMention,
  rejectMcpLog,
  renameOrMoveNote,
  restoreNoteFromTrash,
  restoreSnapshot,
  saveAttachmentFile,
  setMeta,
  simulateMcpProposal,
  togglePinNote,
  toggleTaskInNote,
  trashNote,
  updateNoteContent,
  updateNoteFrontmatter,
} from './core/vaultService';

interface HistoryEntry {
  view: ActiveView;
  noteId: string | null;
}

export default function App() {
  const [ready, setReady] = useState(false);

  // Vault data from IndexedDB (Dexie)
  const [allNotes, setAllNotes] = useState<NoteRecord[]>([]);
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>([]);
  const [mcpLogs, setMcpLogs] = useState<McpLogRecord[]>([]);
  const [syncState, setSyncState] = useState<SyncStateRecord[]>([]);
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);

  // Persistent meta settings
  const [themePreference, setThemePreference] = useState<ThemePreference>('light');
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );
  const theme: ThemeMode =
    themePreference === 'system' ? (systemDark ? 'dark' : 'light') : themePreference;
  const [dotoCounters, setDotoCounters] = useState(true);
  const [editorFontSize, setEditorFontSize] = useState(15);
  const [editorLineWidth, setEditorLineWidth] = useState<LineWidthOption>('standard');
  const [editorSpellCheck, setEditorSpellCheck] = useState(true);
  const [vaultName, setVaultName] = useState('Personal Vault');
  const [userName, setUserName] = useState('Alex');
  const [storageMode, setStorageMode] = useState<'local' | 'gdrive'>('local');
  const [autoSync, setAutoSync] = useState(true);
  const [syncInterval, setSyncInterval] = useState<'30s' | '1m' | '5m' | 'manual'>('1m');
  const [gdriveClientId, setGdriveClientId] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(Date.now());
  const [mcpEnabled, setMcpEnabled] = useState(true);
  const [mcpToken, setMcpToken] = useState('mcp_live_8f3a9d2c');
  const [mcpFolderPerms, setMcpFolderPerms] = useState<Record<string, FolderPermission>>({
    'Projects/': 'rw',
    'Daily/': 'rw',
    'Meetings/': 'rw',
    'Knowledge/': 'rw',
    'Private/': 'hidden',
    'Templates/': 'ro',
  });
  const [mcpProposeOnly, setMcpProposeOnly] = useState(true);
  const [mcpAllowSemantic, setMcpAllowSemantic] = useState(true);
  const [syncSnapshot, setSyncSnapshot] = useState<SyncEngineSnapshot>({
    status: 'local',
    storageMode: 'local',
    isConnected: false,
    email: null,
    displayName: null,
    quota: null,
    lastSyncedAt: Date.now(),
    error: null,
    pendingCount: 0,
    conflictCount: 0,
  });
  const syncEngineRef = useRef<SyncEngine | null>(null);

  // Navigation & layout state
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [secondaryNoteId, setSecondaryNoteId] = useState<string | null>(null);
  const [tabs, setTabs] = useState<TabItem[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([{ view: 'home', noteId: null }]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [splitPane, setSplitPane] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [editorMode, setEditorMode] = useState<EditorMode>('live');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('files');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('backlinks');
  const [savedDbViews, setSavedDbViews] = useState<SavedDatabaseView[]>(DEFAULT_DATABASE_VIEWS);
  const [activeDbViewId, setActiveDbViewId] = useState<string>(DEFAULT_DATABASE_VIEWS[0].id);
  const [dailyIso, setDailyIso] = useState<string>(getTodayIso());
  const [trashInitialTab, setTrashInitialTab] = useState<'trash' | 'history'>('trash');
  const [trashInitialNoteId, setTrashInitialNoteId] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('sync');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchCase, setSearchMatchCase] = useState(false);
  const [searchRegex, setSearchRegex] = useState(false);
  const [searchTagFilter, setSearchTagFilter] = useState<string | null>(null);
  const [searchPathFilter, setSearchPathFilter] = useState<string | null>(null);
  const [searchFocusTrigger, setSearchFocusTrigger] = useState(0);
  const [highlightTerm, setHighlightTerm] = useState<string | undefined>(undefined);
  const [scrollToLine, setScrollToLine] = useState<number | null>(null);
  const [scrollTrigger, setScrollTrigger] = useState(0);

  // Modals & overlays
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('notes');
  const [reviewingMcpLog, setReviewingMcpLog] = useState<McpLogRecord | null>(null);
  const [reviewingConflict, setReviewingConflict] = useState<SyncConflictData | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [renameTarget, setRenameTarget] = useState<NoteRecord | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toastTimerRef = useRef<Map<string, number>>(new Map());

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      toastTimerRef.current.delete(id);
    }, toast.onUndo ? 6500 : 3200);
    toastTimerRef.current.set(id, timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimerRef.current.get(id);
    if (timer) window.clearTimeout(timer);
    toastTimerRef.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load vault from IndexedDB
  const refreshVault = useCallback(async () => {
    const [notesRows, snapRows, mcpRows, syncRows, attRows] = await Promise.all([
      db.notes.toArray(),
      db.snapshots.toArray(),
      db.mcpLogs.toArray(),
      db.syncState.toArray(),
      db.attachments.toArray(),
    ]);
    notesRows.sort((a, b) => b.updatedAt - a.updatedAt);
    snapRows.sort((a, b) => b.createdAt - a.createdAt);
    mcpRows.sort((a, b) => b.timestamp - a.timestamp);
    attRows.sort((a, b) => b.createdAt - a.createdAt);
    setAllNotes(notesRows);
    setSnapshots(snapRows);
    setMcpLogs(mcpRows);
    setSyncState(syncRows);
    setAttachments(attRows);
    return notesRows;
  }, []);

  // Boot & seed
  useEffect(() => {
    let mounted = true;
    (async () => {
      await seedDatabaseIfEmpty();
      const [
        savedTheme,
        savedThemePref,
        savedDoto,
        savedFontSize,
        savedLineWidth,
        savedSpellCheck,
        savedVaultName,
        savedUserName,
        savedStorage,
        savedAutoSync,
        savedInterval,
        savedLastSync,
        savedClientId,
        loadedDbViews,
        savedMcpEnabled,
        savedMcpToken,
        savedMcpFolderPerms,
        savedMcpProposeOnly,
        savedMcpAllowSemantic,
      ] = await Promise.all([
        getMeta<ThemeMode>('theme', 'light'),
        getMeta<ThemePreference | null>('themePreference', null),
        getMeta<boolean>('dotoCounters', true),
        getMeta<number>('editorFontSize', 15),
        getMeta<LineWidthOption>('editorLineWidth', 'standard'),
        getMeta<boolean>('editorSpellCheck', true),
        getMeta<string>('vaultName', 'Personal Vault'),
        getMeta<string>('userName', 'Alex'),
        getMeta<'local' | 'gdrive'>('storageMode', 'local'),
        getMeta<boolean>('autoSync', true),
        getMeta<'30s' | '1m' | '5m' | 'manual'>('syncInterval', '1m'),
        getMeta<number>('lastSyncedAt', Date.now()),
        getMeta<string>('gdriveClientId', ''),
        getMeta<SavedDatabaseView[]>(SAVED_DB_VIEWS_META_KEY, DEFAULT_DATABASE_VIEWS),
        getMeta<boolean>('mcpEnabled', true),
        getMeta<string>('mcpToken', 'mcp_live_8f3a9d2c'),
        getMeta<Record<string, FolderPermission>>('mcpFolderPerms', {
          'Projects/': 'rw',
          'Daily/': 'rw',
          'Meetings/': 'rw',
          'Knowledge/': 'rw',
          'Private/': 'hidden',
          'Templates/': 'ro',
        }),
        getMeta<boolean>('mcpProposeOnly', true),
        getMeta<boolean>('mcpAllowSemantic', true),
      ]);
      const notesRows = await refreshVault();
      if (!mounted) return;
      setThemePreference(savedThemePref ?? savedTheme);
      setDotoCounters(savedDoto);
      setEditorFontSize(savedFontSize);
      setEditorLineWidth(savedLineWidth);
      setEditorSpellCheck(savedSpellCheck);
      setVaultName(savedVaultName);
      setUserName(savedUserName);
      setStorageMode(savedStorage);
      setAutoSync(savedAutoSync);
      setSyncInterval(savedInterval);
      setLastSyncedAt(savedLastSync);
      setGdriveClientId(savedClientId);
      setMcpEnabled(savedMcpEnabled);
      setMcpToken(savedMcpToken);
      setMcpFolderPerms({ 'Private/': 'hidden', ...savedMcpFolderPerms });
      setMcpProposeOnly(savedMcpProposeOnly);
      setMcpAllowSemantic(savedMcpAllowSemantic);
      const validViews =
        Array.isArray(loadedDbViews) && loadedDbViews.length > 0
          ? loadedDbViews
          : DEFAULT_DATABASE_VIEWS;
      setSavedDbViews(validViews);
      setActiveDbViewId(validViews[0].id);

      const firstActive =
        notesRows.find((n) => !n.trashed && n.title === 'Launch Plan') ??
        notesRows.find((n) => !n.trashed) ??
        null;
      if (firstActive) {
        setActiveNoteId(firstActive.id);
        const tab = noteToTab(firstActive);
        setTabs([tab]);
        setActiveTabId(tab.id);
        const second = notesRows.find((n) => !n.trashed && n.id !== firstActive.id);
        if (second) setSecondaryNoteId(second.id);
      }
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshVault]);

  // Listen to OS color scheme changes for 'system' theme preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Toggle dot-matrix Doto KPI counters
  useEffect(() => {
    document.documentElement.classList.toggle('no-doto', !dotoCounters);
  }, [dotoCounters]);

  // Derived collections
  const activeNotes = useMemo(() => allNotes.filter((n) => !n.trashed), [allNotes]);
  const trashedNotes = useMemo(() => allNotes.filter((n) => n.trashed), [allNotes]);

  const activeNote = useMemo(
    () => activeNotes.find((n) => n.id === activeNoteId) ?? activeNotes[0] ?? null,
    [activeNotes, activeNoteId]
  );

  const secondaryNote = useMemo(
    () =>
      activeNotes.find((n) => n.id === secondaryNoteId) ??
      activeNotes.find((n) => n.id !== activeNote?.id) ??
      activeNote,
    [activeNotes, secondaryNoteId, activeNote]
  );

  const allTasks = useMemo<ParsedTask[]>(() => {
    const out: ParsedTask[] = [];
    for (const n of activeNotes) {
      out.push(...extractTasksFromNote(n));
    }
    return out;
  }, [activeNotes]);

  const openTasksCount = useMemo(
    () => allTasks.filter((t) => !t.completed).length,
    [allTasks]
  );

  const totalEdges = useMemo(
    () => activeNotes.reduce((sum, n) => sum + n.links.length, 0),
    [activeNotes]
  );

  const linkedTodayCount = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return activeNotes.filter((n) => n.updatedAt >= startOfDay.getTime()).length;
  }, [activeNotes]);

  const folders = useMemo(() => {
    const set = new Set<string>();
    activeNotes.forEach((n) => {
      const f = getFolderFromPath(n.path);
      if (f) set.add(f);
    });
    return Array.from(set).sort();
  }, [activeNotes]);

  const topLevelFolders = useMemo(() => {
    const set = new Set<string>();
    activeNotes.forEach((n) => {
      if (n.path.includes('/')) {
        const top = n.path.split('/')[0].trim();
        if (top) set.add(`${top}/`);
      }
    });
    return Array.from(set).sort();
  }, [activeNotes]);

  const conflictCount = useMemo(
    () => syncState.filter((s) => s.status === 'conflict').length,
    [syncState]
  );

  const pendingEdit = useMemo(
    () => mcpLogs.find((l) => l.status === 'pending') ?? null,
    [mcpLogs]
  );

  // Initialize SyncEngine lifecycle
  useEffect(() => {
    if (!syncEngineRef.current) {
      syncEngineRef.current = new SyncEngine(undefined, {
        onStateChange: (snap) => {
          setSyncSnapshot(snap);
          setLastSyncedAt(snap.lastSyncedAt);
        },
        onVaultMutated: async () => {
          await refreshVault();
        },
        onConflictDetected: (conflict) => {
          pushToast({
            message: `Sync conflict saved safely: ${conflict.path}`,
            tone: 'amber',
          });
        },
        onToast: (message, tone) => {
          pushToast({ message, tone });
        },
      });
    } else {
      syncEngineRef.current.setCallbacks({
        onStateChange: (snap) => {
          setSyncSnapshot(snap);
          setLastSyncedAt(snap.lastSyncedAt);
        },
        onVaultMutated: async () => {
          await refreshVault();
        },
        onConflictDetected: (conflict) => {
          pushToast({
            message: `Sync conflict saved safely: ${conflict.path}`,
            tone: 'amber',
          });
        },
        onToast: (message, tone) => {
          pushToast({ message, tone });
        },
      });
    }
  }, [pushToast, refreshVault]);

  useEffect(() => {
    if (!ready || !syncEngineRef.current) return;
    void syncEngineRef.current.configure({
      storageMode,
      autoSync,
      pollInterval: syncInterval,
      clientId: gdriveClientId,
    });
  }, [ready, storageMode, autoSync, syncInterval, gdriveClientId]);

  useEffect(() => {
    return () => {
      syncEngineRef.current?.dispose();
    };
  }, []);

  const syncPillState: GlobalSyncPillState =
    syncSnapshot.status === 'syncing'
      ? 'syncing'
      : conflictCount > 0
      ? 'conflict'
      : syncSnapshot.status === 'conflict'
      ? storageMode === 'gdrive' && syncSnapshot.isConnected
        ? 'synced'
        : 'local'
      : syncSnapshot.status;

  // Keep tab labels synced with note renames
  useEffect(() => {
    setTabs((prev) =>
      prev
        .filter((t) => (t.kind === 'note' ? activeNotes.some((n) => n.id === t.noteId) : true))
        .map((t) => {
          if (t.kind !== 'note' || !t.noteId) return t;
          const note = activeNotes.find((n) => n.id === t.noteId);
          return note && note.title !== t.label ? { ...t, label: note.title } : t;
        })
    );
  }, [activeNotes]);

  // History navigation helper
  const pushHistory = useCallback(
    (entry: HistoryEntry) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const last = sliced[sliced.length - 1];
        if (last && last.view === entry.view && last.noteId === entry.noteId) {
          return prev;
        }
        const next = [...sliced, entry].slice(-30);
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex]
  );

  const openNote = useCallback(
    (
      note: NoteRecord,
      opts?: { highlight?: string; lineIndex?: number; asDaily?: boolean; split?: boolean }
    ) => {
      if (opts?.split) {
        setSecondaryNoteId(note.id);
        setSplitPane(true);
        setActiveView('editor');
        return;
      }
      setActiveNoteId(note.id);
      setHighlightTerm(opts?.highlight);
      if (opts?.lineIndex !== undefined) {
        setScrollToLine(opts.lineIndex);
        setScrollTrigger((c) => c + 1);
      } else if (opts?.highlight) {
        setScrollToLine(null);
        setScrollTrigger((c) => c + 1);
      } else {
        setScrollToLine(null);
      }
      const nextView: ActiveView = opts?.asDaily
        ? 'daily'
        : opts?.highlight || opts?.lineIndex !== undefined
        ? 'search'
        : 'editor';
      setActiveView(nextView);

      if (opts?.asDaily) {
        const isoMatch = note.path.match(/^Daily\/(\d{4}-\d{2}-\d{2})\.md$/);
        if (isoMatch) setDailyIso(isoMatch[1]);
        setSidebarTab('daily');
      } else if (nextView === 'search') {
        setSidebarTab('search');
      } else {
        setSidebarTab((prev) => (prev === 'search' ? 'search' : 'files'));
      }

      const tab = noteToTab(note);
      setTabs((prev) => {
        if (prev.some((t) => t.id === tab.id)) return prev;
        return [...prev.slice(-7), tab];
      });
      setActiveTabId(tab.id);
      pushHistory({ view: nextView, noteId: note.id });
    },
    [pushHistory]
  );

  const handleOpenDailyIso = useCallback(
    async (iso: string) => {
      const note = await ensureDailyNote(iso);
      await refreshVault();
      setDailyIso(iso);
      openNote(note, { asDaily: true });
    },
    [openNote, refreshVault]
  );

  const navigateView = useCallback(
    (view: ActiveView) => {
      setFocusMode(false);
      if (view === 'daily') {
        setSidebarTab('daily');
        void handleOpenDailyIso(dailyIso);
        return;
      }
      setActiveView(view);
      if (view === 'editor') {
        setSidebarTab('files');
      } else if (view === 'search') {
        setSidebarTab('search');
        setSidebarOpen(true);
        setSearchFocusTrigger((c) => c + 1);
      } else if (view === 'tasks') {
        setSidebarTab('tasks');
      } else if (view === 'db') {
        setSidebarTab('db');
      } else if (view === 'graph') {
        setSidebarTab('graph');
      }
      if (view !== 'editor') {
        setActiveTabId(null);
      }
      pushHistory({ view, noteId: activeNoteId });
    },
    [activeNoteId, dailyIso, handleOpenDailyIso, pushHistory]
  );

  const handleCreateNote = useCallback(
    async (params?: { folder?: string; title?: string; status?: string }) => {
      const note = await createNote({
        title: params?.title || 'Untitled',
        folder: params?.folder ?? '',
        frontmatter: params?.status ? { status: params.status, priority: 'Medium' } : undefined,
      });
      await refreshVault();
      openNote(note);
      pushToast({ message: `Created "${note.title}"`, tone: 'emerald' });
    },
    [openNote, pushToast, refreshVault]
  );

  const handleUpdateContent = useCallback(
    async (noteId: string, content: string) => {
      await updateNoteContent(noteId, content);
      await refreshVault();
      syncEngineRef.current?.schedulePush();
    },
    [refreshVault]
  );

  const handleUpdateFrontmatter = useCallback(
    async (noteId: string, fm: FrontmatterMap) => {
      await updateNoteFrontmatter(noteId, fm);
      await refreshVault();
    },
    [refreshVault]
  );

  const handleRenameNote = useCallback(
    async (noteId: string, newTitle: string, newFolder?: string) => {
      const res = await renameOrMoveNote(noteId, newTitle, newFolder);
      if (!res) return;
      await refreshVault();
      const actionVerb = newFolder !== undefined ? `Moved to "${newFolder || 'Root'}"` : `Renamed to "${res.note.title}"`;
      const linkMsg =
        res.updatedLinksCount > 0
          ? `${actionVerb} & updated ${res.updatedLinksCount} link${res.updatedLinksCount === 1 ? '' : 's'}`
          : actionVerb;
      pushToast({
        message: linkMsg,
        tone: 'emerald',
        undoLabel: 'Undo',
        onUndo: async () => {
          await res.undo();
          await refreshVault();
          pushToast({ message: 'Action undone', tone: 'neutral' });
        },
      });
    },
    [pushToast, refreshVault]
  );

  const handleUploadImage = useCallback(
    async (file: File): Promise<AttachmentRecord | null> => {
      try {
        const record = await saveAttachmentFile(file);
        await refreshVault();
        pushToast({
          message: `Saved ${record.path} & embedded`,
          tone: 'emerald',
        });
        return record;
      } catch {
        pushToast({ message: 'Failed to save image attachment', tone: 'rose' });
        return null;
      }
    },
    [pushToast, refreshVault]
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const last = next[next.length - 1];
          if (last?.noteId) {
            setActiveNoteId(last.noteId);
            setActiveTabId(last.id);
          } else {
            setActiveTabId(null);
            setActiveView('home');
          }
        }
        return next;
      });
    },
    [activeTabId]
  );

  const handleCloseActiveTab = useCallback(() => {
    if (activeTabId) {
      handleCloseTab(activeTabId);
    } else if (tabs.length > 0) {
      handleCloseTab(tabs[tabs.length - 1].id);
    }
  }, [activeTabId, handleCloseTab, tabs]);

  const handleClickWikiLink = useCallback(
    async (target: string) => {
      const clean = target.split('#')[0].trim();
      const existing = activeNotes.find(
        (n) =>
          n.title.toLowerCase() === clean.toLowerCase() ||
          n.path.replace(/\.md$/i, '').toLowerCase() === clean.toLowerCase()
      );
      if (existing) {
        openNote(existing);
      } else {
        const created = await createNote({ title: clean });
        await refreshVault();
        openNote(created);
        pushToast({ message: `Created linked note "${created.title}"`, tone: 'emerald' });
      }
    },
    [activeNotes, openNote, pushToast, refreshVault]
  );

  const handleClickTag = useCallback((tag: string) => {
    setSearchTagFilter(tag);
    setSidebarTab('search');
    setSidebarOpen(true);
    setActiveView('search');
  }, []);

  const handleToggleTaskLine = useCallback(
    async (noteId: string, absLineIndex: number) => {
      await toggleTaskInNote(noteId, absLineIndex);
      await refreshVault();
    },
    [refreshVault]
  );

  const handleToggleTask = useCallback(
    async (task: ParsedTask) => {
      await toggleTaskInNote(task.noteId, task.lineIndex);
      await refreshVault();
    },
    [refreshVault]
  );

  const handleAddTask = useCallback(
    async (noteId: string, text: string, dueDate: string | null) => {
      await appendTaskToNote(noteId, text, dueDate);
      await refreshVault();
      pushToast({ message: 'Task added to note', tone: 'emerald' });
    },
    [pushToast, refreshVault]
  );

  const persistDbViews = useCallback(async (nextViews: SavedDatabaseView[]) => {
    setSavedDbViews(nextViews);
    await setMeta(SAVED_DB_VIEWS_META_KEY, nextViews);
  }, []);

  const handleUpdateDbView = useCallback(
    (patch: Partial<SavedDatabaseView>) => {
      const targetId = patch.id ?? activeDbViewId;
      const next = savedDbViews.map((v) =>
        v.id === targetId ? { ...v, ...patch } : v
      );
      void persistDbViews(next);
    },
    [activeDbViewId, persistDbViews, savedDbViews]
  );

  const handleCreateDbView = useCallback(() => {
    const newView: SavedDatabaseView = {
      id: `view_${Date.now().toString(36)}`,
      name: `View ${savedDbViews.length + 1}`,
      source: 'all',
      layout: 'table',
      groupBy: 'status',
      sortKey: 'updatedAt',
      sortAsc: false,
      filters: [],
    };
    const next = [...savedDbViews, newView];
    void persistDbViews(next);
    setActiveDbViewId(newView.id);
    navigateView('db');
    pushToast({ message: `Created view "${newView.name}"`, tone: 'emerald' });
  }, [navigateView, persistDbViews, pushToast, savedDbViews]);

  const handleDeleteDbView = useCallback(
    (viewId: string) => {
      if (savedDbViews.length <= 1) return;
      const next = savedDbViews.filter((v) => v.id !== viewId);
      void persistDbViews(next);
      setActiveDbViewId(next[0].id);
      pushToast({ message: 'Removed database view', tone: 'neutral' });
    },
    [persistDbViews, pushToast, savedDbViews]
  );

  const handleInsertTemplate = useCallback(
    async (templateNote: NoteRecord) => {
      let target = activeNote;
      if (!target) {
        target = await createNote({ title: 'Untitled' });
      }
      const prevContent = target.content;
      const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(target.title)
        ? target.title
        : getTodayIso();
      const rendered = renderTemplateBody(templateNote.content, {
        title: target.title,
        dateIso,
      });
      const separator = target.content.trim().length > 0 ? '\n\n' : '';
      const nextContent = `${target.content.trimEnd()}${separator}${rendered}`;
      await updateNoteContent(target.id, nextContent);
      await refreshVault();
      syncEngineRef.current?.schedulePush();
      if (activeView !== 'editor' && activeView !== 'daily') {
        openNote(target);
      }
      pushToast({
        message: `Inserted "${templateNote.title}"`,
        tone: 'emerald',
        undoLabel: 'Undo',
        onUndo: async () => {
          await updateNoteContent(target!.id, prevContent);
          await refreshVault();
          pushToast({ message: 'Template insertion undone', tone: 'neutral' });
        },
      });
    },
    [activeNote, activeView, openNote, pushToast, refreshVault]
  );

  const handleTogglePin = useCallback(
    async (noteId: string) => {
      await togglePinNote(noteId);
      await refreshVault();
    },
    [refreshVault]
  );

  const handleTrashNote = useCallback(
    async (noteId: string) => {
      const target = activeNotes.find((n) => n.id === noteId);
      await trashNote(noteId);
      const nextNotes = await refreshVault();
      setTabs((prev) => prev.filter((t) => t.noteId !== noteId));
      if (activeNoteId === noteId) {
        const fallback = nextNotes.find((n) => !n.trashed && n.id !== noteId) ?? null;
        setActiveNoteId(fallback?.id ?? null);
        if (!fallback) setActiveView('home');
      }
      if (target) {
        pushToast({
          message: `Moved "${target.title}" to Trash`,
          tone: 'amber',
          undoLabel: 'Undo',
          onUndo: async () => {
            await restoreNoteFromTrash(noteId);
            await refreshVault();
          },
        });
      }
    },
    [activeNoteId, activeNotes, pushToast, refreshVault]
  );

  const handleSimulateMcpEdit = useCallback(
    async (note?: NoteRecord) => {
      const target = note ?? activeNote;
      if (!target) return;
      const log = await simulateMcpProposal(target);
      await refreshVault();
      setReviewingMcpLog(log);
      pushToast({ message: 'Drafted MCP edit proposal for review', tone: 'rose' });
    },
    [activeNote, pushToast, refreshVault]
  );

  const handleApproveMcp = useCallback(
    async (logId: string, overrideContent?: string) => {
      await approveMcpLog(logId, overrideContent);
      await refreshVault();
      pushToast({ message: 'Applied edit with pre-MCP snapshot saved', tone: 'emerald' });
    },
    [pushToast, refreshVault]
  );

  const handleRejectMcp = useCallback(
    async (logId: string) => {
      await rejectMcpLog(logId);
      await refreshVault();
      pushToast({ message: 'Proposal rejected', tone: 'neutral' });
    },
    [pushToast, refreshVault]
  );

  const handleTriggerSync = useCallback(async () => {
    if (conflictCount > 0 && activeView !== 'settings') {
      navigateView('settings');
      return;
    }
    await syncEngineRef.current?.syncNow({ silent: false });
  }, [activeView, conflictCount, navigateView]);

  const handleConnectGDrive = useCallback(
    async (clientId: string) => {
      if (!syncEngineRef.current) return;
      try {
        await syncEngineRef.current.connectGoogleDrive(clientId);
        setStorageMode('gdrive');
      } catch {
        // Error surfaced by SyncEngine toast + snapshot
      }
    },
    []
  );

  const handleDisconnectGDrive = useCallback(async () => {
    if (!syncEngineRef.current) return;
    await syncEngineRef.current.disconnectGoogleDrive();
    setStorageMode('local');
  }, []);

  const handleSimulateSyncConflict = useCallback(async () => {
    if (!syncEngineRef.current || !activeNote) return;
    const conflict = await syncEngineRef.current.simulateSyncConflict(activeNote);
    setReviewingConflict(conflict);
  }, [activeNote]);

  const handleImportFiles = useCallback(
    async (files: FileList) => {
      const count = await importMarkdownFiles(files);
      await refreshVault();
      pushToast({
        message: count > 0 ? `Imported ${count} Markdown note${count === 1 ? '' : 's'}` : 'No .md files found',
        tone: count > 0 ? 'emerald' : 'amber',
      });
    },
    [pushToast, refreshVault]
  );

  const handleToggleTheme = useCallback(async () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
    await Promise.all([setMeta('theme', next), setMeta('themePreference', next)]);
  }, [theme]);

  const handleCycleEditorMode = useCallback(() => {
    setEditorMode((prev) => (prev === 'live' ? 'source' : prev === 'source' ? 'read' : 'live'));
  }, []);

  const handleGoBack = () => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    const entry = history[nextIdx];
    setHistoryIndex(nextIdx);
    setActiveView(entry.view);
    if (entry.noteId) setActiveNoteId(entry.noteId);
  };

  const handleGoForward = () => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    const entry = history[nextIdx];
    setHistoryIndex(nextIdx);
    setActiveView(entry.view);
    if (entry.noteId) setActiveNoteId(entry.noteId);
  };

  // Global Windows keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && !e.shiftKey && !e.altKey && key === 'o') {
        e.preventDefault();
        if (paletteOpen && paletteMode === 'notes') {
          setPaletteOpen(false);
        } else {
          setPaletteMode('notes');
          setPaletteOpen(true);
        }
      } else if (mod && !e.shiftKey && !e.altKey && key === 'p') {
        e.preventDefault();
        if (paletteOpen && paletteMode === 'commands') {
          setPaletteOpen(false);
        } else {
          setPaletteMode('commands');
          setPaletteOpen(true);
        }
      } else if (mod && e.shiftKey && !e.altKey && key === 'f') {
        e.preventDefault();
        navigateView('search');
      } else if (mod && !e.shiftKey && !e.altKey && key === 'n') {
        e.preventDefault();
        void handleCreateNote();
      } else if (mod && !e.shiftKey && !e.altKey && key === 'w') {
        e.preventDefault();
        handleCloseActiveTab();
      } else if (mod && !e.shiftKey && !e.altKey && key === 'e') {
        e.preventDefault();
        handleCycleEditorMode();
      } else if (mod && e.shiftKey && !e.altKey && (e.key === '\\' || e.key === '|' || e.code === 'Backslash')) {
        e.preventDefault();
        setSplitPane((s) => !s);
        if (activeView !== 'editor' && activeView !== 'daily') {
          setActiveView('editor');
        }
      } else if (mod && !e.shiftKey && !e.altKey && (e.key === '\\' || e.code === 'Backslash')) {
        e.preventDefault();
        setSidebarOpen((s) => !s);
      } else if (mod && e.altKey && !e.shiftKey && key === 'i') {
        e.preventDefault();
        setInspectorOpen((i) => !i);
      } else if (mod && e.altKey && !e.shiftKey && key === 'd') {
        e.preventDefault();
        void handleOpenDailyIso(getTodayIso());
      } else if (mod && !e.shiftKey && !e.altKey && e.key === ',') {
        e.preventDefault();
        navigateView('settings');
      } else if (e.key === 'F2' && activeNote && !paletteOpen && !reviewingMcpLog) {
        e.preventDefault();
        setRenameTarget(activeNote);
        setRenameInput(activeNote.title);
      } else if (e.key === 'Escape') {
        if (renameTarget) setRenameTarget(null);
        else if (contextMenu) setContextMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeNote,
    activeView,
    contextMenu,
    handleCloseActiveTab,
    handleCreateNote,
    handleCycleEditorMode,
    handleOpenDailyIso,
    navigateView,
    paletteMode,
    paletteOpen,
    renameTarget,
    reviewingMcpLog,
  ]);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#EFEEEC] dark:bg-[#0D0E11] text-[#6C6C72] dark:text-[#9B9CA3] text-[14px]">
        Loading Lumina Vault…
      </div>
    );
  }

  const showEditorWorkspace =
    activeView === 'editor' || activeView === 'daily' || activeView === 'search';

  const isDailyView = activeView === 'daily';

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#EFEEEC] dark:bg-[#0D0E11] text-[#18181A] dark:text-[#F2F2F4]">
      {/* Persistent Top Chrome */}
      {!focusMode && (
        <TopChrome
          vaultName={vaultName}
          activeView={activeView}
          tabs={tabs}
          activeTabId={activeTabId}
          sidebarOpen={sidebarOpen}
          inspectorOpen={inspectorOpen}
          splitPane={splitPane}
          canGoBack={historyIndex > 0}
          canGoForward={historyIndex < history.length - 1}
          syncPillState={syncPillState}
          conflictCount={conflictCount}
          theme={theme}
          notesCount={activeNotes.length}
          settingsBadge={settingsSection === 'mcp' ? 'Local MCP Bridge' : 'Desktop v2.4'}
          onToggleSidebar={() => setSidebarOpen((s) => !s)}
          onToggleInspector={() => setInspectorOpen((i) => !i)}
          onToggleSplitPane={() => {
            setSplitPane((s) => !s);
            if (!splitPane && !showEditorWorkspace) setActiveView('editor');
          }}
          onToggleTheme={handleToggleTheme}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
          onSelectTab={(tab) => {
            setActiveTabId(tab.id);
            if (tab.kind === 'note' && tab.noteId) {
              const target = activeNotes.find((n) => n.id === tab.noteId);
              if (target) openNote(target);
            } else if (tab.view) {
              navigateView(tab.view);
            }
          }}
          onCloseTab={handleCloseTab}
          onNewNote={() => handleCreateNote()}
          onOpenQuickSwitcher={() => {
            setPaletteMode('notes');
            setPaletteOpen(true);
          }}
          onOpenCommandPalette={() => {
            setPaletteMode('commands');
            setPaletteOpen(true);
          }}
          onOpenSettings={() => navigateView('settings')}
          onOpenHome={() => navigateView('home')}
          onOpenTrash={() => {
            setTrashInitialTab('trash');
            navigateView('trash');
          }}
          onTriggerSync={handleTriggerSync}
          onSwitchVaultName={async (name) => {
            setVaultName(name);
            await setMeta('vaultName', name);
          }}
        />
      )}

      {/* Main Workspace Area */}
      <main className="flex-1 min-h-0 flex gap-4 px-4 pb-4 pt-2 overflow-hidden">
        {/* Persistent Slim Icon Rail (shown on all views except Focus mode) */}
        {!focusMode && (
          <IconRail
            activeView={activeView}
            onNavigateView={navigateView}
            onOpenSettings={() => navigateView('settings')}
          />
        )}

        {/* Left Collapsible Sidebar (hidden on Home, Settings, Trash, and Focus mode) */}
        {!focusMode &&
          activeView !== 'home' &&
          activeView !== 'settings' &&
          activeView !== 'trash' &&
          sidebarOpen && (
          <div className="hidden md:flex shrink-0 h-full">
            <LeftSidebar
              notes={activeNotes}
              activeNoteId={activeNote?.id ?? null}
              activeView={activeView}
              sidebarTab={sidebarTab}
              searchQuery={searchQuery}
              searchMatchCase={searchMatchCase}
              searchRegex={searchRegex}
              searchTagFilter={searchTagFilter}
              searchPathFilter={searchPathFilter}
              searchFocusTrigger={searchFocusTrigger}
              dailyIso={dailyIso}
              onChangeSidebarTab={(tab) => {
                setSidebarTab(tab);
                if (tab === 'search') {
                  setActiveView('search');
                  setSearchFocusTrigger((c) => c + 1);
                } else if (tab === 'daily') handleOpenDailyIso(dailyIso);
                else if (tab === 'tasks') setActiveView('tasks');
                else if (tab === 'db') setActiveView('db');
                else if (tab === 'graph') setActiveView('graph');
              }}
              onSelectNote={(note, term, lineIdx) =>
                openNote(note, { highlight: term, lineIndex: lineIdx })
              }
              onNavigateView={navigateView}
              onCreateNote={(folder) => handleCreateNote({ folder })}
              onMoveNoteToFolder={(noteId, folder) => {
                const target = activeNotes.find((n) => n.id === noteId);
                if (target) handleRenameNote(noteId, target.title, folder);
              }}
              onContextMenu={(e, note) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY, note });
              }}
              onSearchQueryChange={setSearchQuery}
              onToggleMatchCase={() => setSearchMatchCase((v) => !v)}
              onToggleRegex={() => setSearchRegex((v) => !v)}
              onSetTagFilter={setSearchTagFilter}
              onSetPathFilter={setSearchPathFilter}
              onSelectDailyIso={handleOpenDailyIso}
              onOpenSettings={() => navigateView('settings')}
              openTasksCount={openTasksCount}
              totalEdges={totalEdges}
              savedDbViews={savedDbViews}
              activeDbViewId={activeDbViewId}
              onSelectDbView={(id) => {
                setActiveDbViewId(id);
                navigateView('db');
              }}
              onCreateDbView={handleCreateDbView}
            />
          </div>
        )}

        {/* Active Center View */}
        {activeView === 'home' && (
          <VaultHome
            userName={userName}
            notes={activeNotes}
            tasks={allTasks}
            mcpLogs={mcpLogs}
            pendingEdit={pendingEdit}
            linkedTodayCount={linkedTodayCount}
            lastSyncedAt={lastSyncedAt}
            onNavigateView={navigateView}
            onSelectNote={(n) => openNote(n)}
            onToggleTask={handleToggleTask}
            onImportFiles={handleImportFiles}
            onReviewPendingMcp={(log) => setReviewingMcpLog(log)}
            onOpenSettings={() => {
              setSettingsSection('mcp');
              navigateView('settings');
            }}
            onCreateDailyToday={() => handleOpenDailyIso(getTodayIso())}
            onTriggerSync={handleTriggerSync}
            onCreateNote={() => handleCreateNote()}
          />
        )}

        {showEditorWorkspace && activeNote && (
          <div className="flex-1 min-w-0 h-full flex gap-3.5 overflow-hidden">
            <div className="flex-1 min-w-0 h-full">
              <EditorPane
                note={activeNote}
                notes={activeNotes}
                attachments={attachments}
                editorMode={editorMode}
                editorFontSize={editorFontSize}
                editorLineWidth={editorLineWidth}
                editorSpellCheck={editorSpellCheck}
                theme={theme}
                focusMode={focusMode}
                compact={splitPane}
                isDailyView={isDailyView}
                highlightTerm={activeView === 'search' ? highlightTerm || searchQuery : undefined}
                scrollToLine={activeView === 'search' ? scrollToLine : null}
                scrollTrigger={scrollTrigger}
                onChangeMode={setEditorMode}
                onToggleFocusMode={() => setFocusMode((f) => !f)}
                onUpdateContent={handleUpdateContent}
                onUpdateFrontmatter={handleUpdateFrontmatter}
                onRenameNote={(id, title) => handleRenameNote(id, title)}
                onTogglePin={handleTogglePin}
                onOpenHistory={(note) => {
                  setTrashInitialTab('history');
                  setTrashInitialNoteId(note.id);
                  navigateView('trash');
                }}
                onTrashNote={handleTrashNote}
                onClickWikiLink={handleClickWikiLink}
                onClickTag={handleClickTag}
                onToggleTaskLine={handleToggleTaskLine}
                onSimulateMcpEdit={handleSimulateMcpEdit}
                onChangeDailyDate={handleOpenDailyIso}
                onUploadImage={handleUploadImage}
              />
            </div>

            {splitPane && secondaryNote && (
              <div className="hidden lg:block flex-1 min-w-0 h-full">
                <EditorPane
                  note={secondaryNote}
                  notes={activeNotes}
                  attachments={attachments}
                  editorMode={editorMode}
                  editorFontSize={editorFontSize}
                  editorLineWidth={editorLineWidth}
                  editorSpellCheck={editorSpellCheck}
                  theme={theme}
                  compact
                  onChangeMode={setEditorMode}
                  onUpdateContent={handleUpdateContent}
                  onUpdateFrontmatter={handleUpdateFrontmatter}
                  onRenameNote={(id, title) => handleRenameNote(id, title)}
                  onTogglePin={handleTogglePin}
                  onOpenHistory={(note) => {
                    setTrashInitialTab('history');
                    setTrashInitialNoteId(note.id);
                    navigateView('trash');
                  }}
                  onTrashNote={handleTrashNote}
                  onClickWikiLink={handleClickWikiLink}
                  onClickTag={handleClickTag}
                  onToggleTaskLine={handleToggleTaskLine}
                  onSimulateMcpEdit={handleSimulateMcpEdit}
                  onUploadImage={handleUploadImage}
                />
              </div>
            )}
          </div>
        )}

        {activeView === 'db' && (() => {
          const activeDbView =
            savedDbViews.find((v) => v.id === activeDbViewId) ?? savedDbViews[0];
          if (!activeDbView) return null;
          return (
            <DatabaseView
              notes={activeNotes}
              activeView={activeDbView}
              canDeleteView={savedDbViews.length > 1}
              onUpdateView={handleUpdateDbView}
              onDeleteView={handleDeleteDbView}
              onSelectNote={(note) => openNote(note)}
              onUpdateFrontmatter={handleUpdateFrontmatter}
              onCreateNote={(params) => handleCreateNote(params)}
            />
          );
        })()}

        {activeView === 'tasks' && (
          <TasksView
            notes={activeNotes}
            tasks={allTasks}
            onToggleTask={handleToggleTask}
            onAddTask={handleAddTask}
            onSelectNoteById={(noteId) => {
              const target = activeNotes.find((n) => n.id === noteId);
              if (target) openNote(target);
            }}
          />
        )}

        {activeView === 'graph' && (
          <KnowledgeGraphView
            notes={activeNotes}
            attachments={attachments}
            activeNoteId={activeNote?.id ?? null}
            theme={theme}
            onOpenNote={(note) => openNote(note)}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            vaultName={vaultName}
            userName={userName}
            themePreference={themePreference}
            dotoCounters={dotoCounters}
            editorMode={editorMode}
            editorFontSize={editorFontSize}
            editorLineWidth={editorLineWidth}
            editorSpellCheck={editorSpellCheck}
            storageMode={storageMode}
            autoSync={autoSync}
            syncInterval={syncInterval}
            gdriveClientId={gdriveClientId}
            syncSnapshot={syncSnapshot}
            lastSyncedAt={lastSyncedAt}
            notesCount={activeNotes.length}
            attachmentsCount={attachments.length}
            trashedCount={trashedNotes.length}
            topLevelFolders={topLevelFolders}
            syncState={syncState}
            mcpLogs={mcpLogs}
            mcpEnabled={mcpEnabled}
            mcpToken={mcpToken}
            mcpFolderPerms={mcpFolderPerms}
            mcpProposeOnly={mcpProposeOnly}
            mcpAllowSemantic={mcpAllowSemantic}
            activeSection={settingsSection}
            onChangeSection={setSettingsSection}
            onChangeVaultName={async (name) => {
              setVaultName(name);
              await setMeta('vaultName', name);
            }}
            onChangeUserName={async (name) => {
              setUserName(name);
              await setMeta('userName', name);
            }}
            onChangeThemePreference={async (pref) => {
              setThemePreference(pref);
              const resolved: ThemeMode =
                pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
              await Promise.all([
                setMeta('themePreference', pref),
                setMeta('theme', resolved),
              ]);
            }}
            onChangeDotoCounters={async (enabled) => {
              setDotoCounters(enabled);
              await setMeta('dotoCounters', enabled);
            }}
            onChangeEditorMode={setEditorMode}
            onChangeEditorFontSize={async (size) => {
              setEditorFontSize(size);
              await setMeta('editorFontSize', size);
            }}
            onChangeEditorLineWidth={async (width) => {
              setEditorLineWidth(width);
              await setMeta('editorLineWidth', width);
            }}
            onChangeEditorSpellCheck={async (enabled) => {
              setEditorSpellCheck(enabled);
              await setMeta('editorSpellCheck', enabled);
            }}
            onChangeStorageMode={async (mode) => {
              setStorageMode(mode);
              await setMeta('storageMode', mode);
            }}
            onChangeAutoSync={async (val) => {
              setAutoSync(val);
              await setMeta('autoSync', val);
            }}
            onChangeSyncInterval={async (val) => {
              setSyncInterval(val);
              await setMeta('syncInterval', val);
            }}
            onChangeGDriveClientId={async (val) => {
              setGdriveClientId(val);
              await setMeta('gdriveClientId', val);
            }}
            onConnectGDrive={handleConnectGDrive}
            onDisconnectGDrive={handleDisconnectGDrive}
            onTriggerSync={handleTriggerSync}
            onResolveSyncConflict={(state) => {
              const conflict = buildConflictDataFromState(state, activeNotes);
              if (conflict) setReviewingConflict(conflict);
            }}
            onSimulateSyncConflict={handleSimulateSyncConflict}
            onExportZip={async () => {
              await exportVaultAsZip();
              pushToast({ message: 'Exported vault ZIP backup', tone: 'emerald' });
            }}
            onImportFiles={handleImportFiles}
            onClearCache={async () => {
              await clearAndReseedVault();
              await seedDatabaseIfEmpty();
              const notesRows = await refreshVault();
              const first = notesRows.find((n) => !n.trashed) ?? null;
              setActiveNoteId(first?.id ?? null);
              setTabs(first ? [noteToTab(first)] : []);
              setActiveTabId(first ? noteToTab(first).id : null);
              setActiveView('home');
              pushToast({ message: 'Vault cache reset & re-seeded', tone: 'emerald' });
            }}
            onOpenTrash={() => {
              setTrashInitialTab('trash');
              navigateView('trash');
            }}
            onReviewMcpLog={(log) => setReviewingMcpLog(log)}
            onSimulateMcpEdit={() => handleSimulateMcpEdit()}
            onOpenNoteByPath={(p) => {
              const target = activeNotes.find((x) => x.path === p);
              if (target) openNote(target);
            }}
            onChangeMcpEnabled={async (enabled) => {
              setMcpEnabled(enabled);
              await setMeta('mcpEnabled', enabled);
            }}
            onRegenerateMcpToken={async (nextToken) => {
              setMcpToken(nextToken);
              await setMeta('mcpToken', nextToken);
              pushToast({ message: 'Generated new bearer token', tone: 'emerald' });
            }}
            onChangeMcpFolderPerms={async (perms) => {
              setMcpFolderPerms(perms);
              await setMeta('mcpFolderPerms', perms);
            }}
            onChangeMcpProposeOnly={async (val) => {
              setMcpProposeOnly(val);
              await setMeta('mcpProposeOnly', val);
            }}
            onChangeMcpAllowSemantic={async (val) => {
              setMcpAllowSemantic(val);
              await setMeta('mcpAllowSemantic', val);
            }}
          />
        )}

        {activeView === 'trash' && (
          <TrashHistoryView
            notes={activeNotes}
            trashedNotes={trashedNotes}
            snapshots={snapshots}
            initialTab={trashInitialTab}
            initialNoteId={trashInitialNoteId}
            conflictCount={conflictCount}
            pendingMcpCount={mcpLogs.filter((l) => l.status === 'pending').length}
            onOpenSettingsSection={(sec) => {
              setSettingsSection(sec);
              navigateView('settings');
            }}
            onRestoreNote={async (id) => {
              await restoreNoteFromTrash(id);
              await refreshVault();
              pushToast({ message: 'Note restored from Trash', tone: 'emerald' });
            }}
            onDeletePermanently={async (id) => {
              await deleteNotePermanently(id);
              await refreshVault();
              pushToast({ message: 'Note deleted permanently', tone: 'neutral' });
            }}
            onEmptyTrash={async () => {
              await emptyTrash();
              await refreshVault();
              pushToast({ message: 'Trash emptied', tone: 'neutral' });
            }}
            onRestoreSnapshot={async (snapId) => {
              const restored = await restoreSnapshot(snapId);
              await refreshVault();
              if (restored) {
                openNote(restored);
                pushToast({ message: `Restored "${restored.title}"`, tone: 'emerald' });
              }
            }}
          />
        )}

        {/* Right Floating Inspector */}
        {!focusMode && showEditorWorkspace && inspectorOpen && activeNote && (
          <div className="hidden xl:flex shrink-0 h-full">
            <RightInspector
              activeNote={activeNote}
              notes={activeNotes}
              mcpLogs={mcpLogs}
              inspectorTab={inspectorTab}
              isDailyView={isDailyView}
              onChangeTab={setInspectorTab}
              onSelectNote={(n) => openNote(n)}
              onClickWikiLink={handleClickWikiLink}
              onLinkUnlinkedMention={async (srcId, targetTitle) => {
                const prevContent = activeNotes.find((n) => n.id === srcId)?.content;
                await linkUnlinkedMention(srcId, targetTitle);
                await refreshVault();
                pushToast({
                  message: `Linked mention to [[${targetTitle}]]`,
                  tone: 'emerald',
                  undoLabel: prevContent !== undefined ? 'Undo' : undefined,
                  onUndo:
                    prevContent !== undefined
                      ? async () => {
                          await updateNoteContent(srcId, prevContent);
                          await refreshVault();
                        }
                      : undefined,
                });
              }}
              onReviewMcpLog={(log) => setReviewingMcpLog(log)}
              onSelectDailyIso={handleOpenDailyIso}
              onSimulateMcpEdit={handleSimulateMcpEdit}
            />
          </div>
        )}
      </main>

      {/* D4 Quick Switcher / Command Palette */}
      <CommandPaletteModal
        open={paletteOpen}
        mode={paletteMode}
        notes={activeNotes}
        theme={theme}
        editorMode={editorMode}
        splitPane={splitPane}
        sidebarOpen={sidebarOpen}
        inspectorOpen={inspectorOpen}
        onClose={() => setPaletteOpen(false)}
        onChangeMode={setPaletteMode}
        onSelectNote={(n) => openNote(n)}
        onInsertTemplate={handleInsertTemplate}
        onCreateNoteWithTitle={(title) => handleCreateNote({ title })}
        onCloseActiveTab={handleCloseActiveTab}
        onNavigateView={navigateView}
        onOpenDailyToday={() => handleOpenDailyIso(getTodayIso())}
        onToggleEditorMode={handleCycleEditorMode}
        onToggleSidebar={() => setSidebarOpen((s) => !s)}
        onToggleInspector={() => setInspectorOpen((i) => !i)}
        onToggleSplitPane={() => {
          setSplitPane((s) => !s);
          if (!splitPane && !showEditorWorkspace) setActiveView('editor');
        }}
        onToggleTheme={handleToggleTheme}
        onTriggerSync={handleTriggerSync}
        onSimulateMcpEdit={() => handleSimulateMcpEdit()}
      />

      {/* D11 Diff & Sync Conflict Review Modal */}
      <DiffReviewModal
        log={reviewingMcpLog}
        conflict={reviewingConflict}
        onClose={() => {
          setReviewingMcpLog(null);
          setReviewingConflict(null);
        }}
        onApprove={handleApproveMcp}
        onReject={handleRejectMcp}
        onOpenManualEdit={(path) => {
          const target = activeNotes.find((n) => n.path === path);
          if (target) openNote(target);
        }}
        onResolveConflictKeepMine={(path) => {
          void syncEngineRef.current?.resolveConflictKeepMine(path);
        }}
        onResolveConflictKeepCloud={(path) => {
          void syncEngineRef.current?.resolveConflictKeepCloud(path);
        }}
        onResolveConflictKeepBoth={(path) => {
          void syncEngineRef.current?.resolveConflictKeepBoth(path);
        }}
      />

      {/* Right-click Note Context Menu */}
      <ContextMenu
        menu={contextMenu}
        folders={folders}
        onClose={() => setContextMenu(null)}
        onOpenSplit={(note) => openNote(note, { split: true })}
        onRename={(note) => {
          setRenameTarget(note);
          setRenameInput(note.title);
        }}
        onDuplicate={async (note) => {
          const copy = await duplicateNote(note.id);
          await refreshVault();
          if (copy) openNote(copy);
        }}
        onTogglePin={(note) => handleTogglePin(note.id)}
        onViewHistory={(note) => {
          setTrashInitialTab('history');
          setTrashInitialNoteId(note.id);
          navigateView('trash');
        }}
        onCopyLink={(note) => {
          navigator.clipboard?.writeText(`[[${note.title}]]`).catch(() => {});
          pushToast({ message: `Copied [[${note.title}]]`, tone: 'emerald' });
        }}
        onMoveToFolder={(note, folder) => handleRenameNote(note.id, note.title, folder)}
        onTrash={(note) => handleTrashNote(note.id)}
      />

      {/* F2 Rename Modal with Auto Link Refactoring */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-[#18181A]/25 dark:bg-black/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRenameTarget(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const next = renameInput.trim();
              const target = renameTarget;
              setRenameTarget(null);
              if (next && next !== target.title) {
                await handleRenameNote(target.id, next);
              }
            }}
            className="frosted-modal pane-shadow w-full max-w-[440px] rounded-[26px] p-6 border border-white/80 dark:border-white/[0.08]"
          >
            <h3 className="text-[18px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Rename note & refactor links
            </h3>
            <p className="mt-1 text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
              All <code className="font-mono">[[{renameTarget.title}]]</code> backlinks across the vault will update automatically.
            </p>
            <input
              autoFocus
              type="text"
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              className="mt-4 w-full px-4 py-2.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] text-[14px] text-[#18181A] dark:text-[#F2F2F4] outline-none border border-black/[0.06] dark:border-white/[0.08]"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full text-[13px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]"
              >
                Rename
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom-right Toast Notifications */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
