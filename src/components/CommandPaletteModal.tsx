import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  Columns2,
  CornerDownLeft,
  Cpu,
  FilePlus2,
  FileText,
  FileCode2,
  GitFork,
  Home,
  Kanban,
  Moon,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Trash2,
  Type,
  X,
  XCircle,
} from 'lucide-react';
import { formatRelativeTime, getFolderFromPath, parseFrontmatter } from '../core/parser';
import { ActiveView, EditorMode, NoteRecord, ThemeMode } from '../core/types';

export type PaletteMode = 'notes' | 'commands' | 'templates';

type CommandCategory = 'Navigation' | 'Editor' | 'Views' | 'Sync' | 'MCP' | 'Theme';

interface CommandPaletteModalProps {
  open: boolean;
  mode: PaletteMode;
  notes: NoteRecord[];
  theme: ThemeMode;
  editorMode: EditorMode;
  splitPane: boolean;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  onClose: () => void;
  onChangeMode: (mode: PaletteMode) => void;
  onSelectNote: (note: NoteRecord) => void;
  onInsertTemplate: (templateNote: NoteRecord) => void;
  onCreateNoteWithTitle: (title: string) => void;
  onCloseActiveTab: () => void;
  onNavigateView: (view: ActiveView) => void;
  onOpenDailyToday: () => void;
  onToggleEditorMode: () => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onToggleSplitPane: () => void;
  onToggleTheme: () => void;
  onTriggerSync: () => void;
  onSimulateMcpEdit: () => void;
}

interface PaletteCommand {
  id: string;
  label: string;
  category: CommandCategory;
  shortcut?: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
  keepOpen?: boolean;
  action: () => void;
}

interface PaletteRow {
  id: string;
  kind: 'note' | 'create' | 'command' | 'template';
  note?: NoteRecord;
  snippet?: string;
  command?: PaletteCommand;
  createTitle?: string;
  showCategoryHeader?: boolean;
}

const CATEGORY_ORDER: CommandCategory[] = [
  'Navigation',
  'Editor',
  'Views',
  'Sync',
  'MCP',
  'Theme',
];

function fuzzyScore(text: string, query: string): number {
  const t = text.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 500 + (100 - Math.min(100, t.length));
  const idx = t.indexOf(q);
  if (idx !== -1) return 300 - idx;
  let ti = 0;
  let qi = 0;
  let score = 0;
  let streak = 0;
  while (ti < t.length && qi < q.length) {
    if (t[ti] === q[qi]) {
      streak++;
      score += 5 + streak * 3;
      qi++;
    } else {
      streak = 0;
    }
    ti++;
  }
  return qi === q.length ? score : 0;
}

function extractNoteSnippet(note: NoteRecord): string {
  const { body } = parseFrontmatter(note.content);
  const firstLine = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith('```') && !l.startsWith('$$') && !l.startsWith('|'));
  if (!firstLine) return 'Empty note';
  return firstLine
    .replace(/^#+\s*/, '')
    .replace(/^>\s*\[![A-Za-z]+\][+-]?\s*/, '')
    .replace(/^[-*]\s+\[[ xX]\]\s*/, '')
    .slice(0, 96);
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  mode,
  notes,
  theme,
  editorMode,
  splitPane,
  sidebarOpen,
  inspectorOpen,
  onClose,
  onChangeMode,
  onSelectNote,
  onInsertTemplate,
  onCreateNoteWithTitle,
  onCloseActiveTab,
  onNavigateView,
  onOpenDailyToday,
  onToggleEditorMode,
  onToggleSidebar,
  onToggleInspector,
  onToggleSplitPane,
  onToggleTheme,
  onTriggerSync,
  onSimulateMcpEdit,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open, mode]);

  const commands = useMemo<PaletteCommand[]>(
    () => [
      // Navigation
      {
        id: 'new-note',
        label: 'New Note',
        category: 'Navigation',
        shortcut: 'Ctrl+N',
        icon: FilePlus2,
        action: () => onCreateNoteWithTitle('Untitled'),
      },
      {
        id: 'daily-note',
        label: "Open Today's Daily Note",
        category: 'Navigation',
        shortcut: 'Ctrl+Alt+D',
        icon: Calendar,
        action: onOpenDailyToday,
      },
      {
        id: 'global-search',
        label: 'Global Search',
        category: 'Navigation',
        shortcut: 'Ctrl+Shift+F',
        icon: Search,
        action: () => onNavigateView('search'),
      },
      {
        id: 'close-tab',
        label: 'Close Active Tab',
        category: 'Navigation',
        shortcut: 'Ctrl+W',
        icon: XCircle,
        action: onCloseActiveTab,
      },
      {
        id: 'vault-home',
        label: 'Go to Vault Home',
        category: 'Navigation',
        icon: Home,
        action: () => onNavigateView('home'),
      },
      {
        id: 'open-settings',
        label: 'Open Settings',
        category: 'Navigation',
        shortcut: 'Ctrl+,',
        icon: Settings,
        action: () => onNavigateView('settings'),
      },
      // Editor
      {
        id: 'insert-template',
        label: 'Insert Template',
        category: 'Editor',
        icon: FileCode2,
        keepOpen: true,
        action: () => onChangeMode('templates'),
      },
      {
        id: 'toggle-editor-mode',
        label: `Cycle Editor Mode (Current: ${editorMode})`,
        category: 'Editor',
        shortcut: 'Ctrl+E',
        icon: Type,
        action: onToggleEditorMode,
      },
      {
        id: 'toggle-sidebar',
        label: sidebarOpen ? 'Hide Left Sidebar' : 'Show Left Sidebar',
        category: 'Editor',
        shortcut: 'Ctrl+\\',
        icon: PanelLeft,
        action: onToggleSidebar,
      },
      {
        id: 'toggle-split-pane',
        label: splitPane ? 'Close Split Pane' : 'Open Split Pane',
        category: 'Editor',
        shortcut: 'Ctrl+Shift+\\',
        icon: Columns2,
        action: onToggleSplitPane,
      },
      {
        id: 'toggle-inspector',
        label: inspectorOpen ? 'Hide Right Inspector' : 'Show Right Inspector',
        category: 'Editor',
        shortcut: 'Ctrl+Alt+I',
        icon: PanelRight,
        action: onToggleInspector,
      },
      // Views
      {
        id: 'knowledge-graph',
        label: 'Open Knowledge Graph',
        category: 'Views',
        icon: GitFork,
        action: () => onNavigateView('graph'),
      },
      {
        id: 'database-kanban',
        label: 'Open Database (Kanban & Table)',
        category: 'Views',
        icon: Kanban,
        action: () => onNavigateView('db'),
      },
      {
        id: 'tasks-aggregator',
        label: 'Open Global Tasks',
        category: 'Views',
        icon: CheckSquare,
        action: () => onNavigateView('tasks'),
      },
      {
        id: 'open-trash',
        label: 'Open Trash & Version History',
        category: 'Views',
        icon: Trash2,
        action: () => onNavigateView('trash'),
      },
      // Sync
      {
        id: 'sync-now',
        label: 'Sync Vault Now',
        category: 'Sync',
        icon: RefreshCw,
        action: onTriggerSync,
      },
      // MCP
      {
        id: 'mcp-proposal',
        label: 'Draft MCP Edit Proposal for Active Note',
        category: 'MCP',
        icon: Cpu,
        action: onSimulateMcpEdit,
      },
      // Theme
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        category: 'Theme',
        icon: theme === 'dark' ? Sun : Moon,
        action: onToggleTheme,
      },
    ],
    [
      editorMode,
      splitPane,
      sidebarOpen,
      inspectorOpen,
      theme,
      onCreateNoteWithTitle,
      onCloseActiveTab,
      onOpenDailyToday,
      onNavigateView,
      onToggleEditorMode,
      onToggleSidebar,
      onToggleInspector,
      onToggleSplitPane,
      onToggleTheme,
      onTriggerSync,
      onSimulateMcpEdit,
      onChangeMode,
    ]
  );

  const rows = useMemo<PaletteRow[]>(() => {
    const q = query.trim();
    if (mode === 'notes') {
      const scored = notes
        .map((n) => {
          const titleScore = fuzzyScore(n.title, q);
          const pathScore = fuzzyScore(n.path, q) * 0.65;
          const tagScore = n.tags.some((t) => t.toLowerCase().includes(q.toLowerCase())) ? 130 : 0;
          const bodyScore =
            q && n.content.toLowerCase().includes(q.toLowerCase()) ? 90 : 0;
          const score = q
            ? Math.max(titleScore, pathScore, tagScore, bodyScore)
            : n.pinned
            ? 500
            : 100 + n.updatedAt / 1e12;
          return { note: n, score };
        })
        .filter((item) => (!q ? true : item.score > 0))
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);

      const list: PaletteRow[] = scored.map((s) => ({
        id: `note:${s.note.id}`,
        kind: 'note',
        note: s.note,
        snippet: extractNoteSnippet(s.note),
      }));

      const exactExists =
        q.length > 0 && notes.some((n) => n.title.toLowerCase() === q.toLowerCase());
      if (q.length > 0 && !exactExists) {
        list.push({
          id: `create:${q}`,
          kind: 'create',
          createTitle: q,
        });
      }
      return list;
    }

    if (mode === 'templates') {
      const templates = notes.filter((n) => n.path.startsWith('Templates/'));
      return templates
        .map((n) => ({
          note: n,
          score: q ? Math.max(fuzzyScore(n.title, q), fuzzyScore(n.content, q) * 0.4) : 1,
        }))
        .filter((item) => (!q ? true : item.score > 0))
        .sort((a, b) => b.score - a.score)
        .map((item) => ({
          id: `tpl:${item.note.id}`,
          kind: 'template' as const,
          note: item.note,
          snippet: extractNoteSnippet(item.note),
        }));
    }

    const filteredCmds = commands
      .map((c) => {
        const score = q
          ? Math.max(
              fuzzyScore(c.label, q),
              fuzzyScore(c.category, q) * 0.75,
              c.shortcut ? fuzzyScore(c.shortcut, q) * 0.6 : 0
            )
          : 1;
        return { cmd: c, score };
      })
      .filter((item) => (!q ? true : item.score > 0))
      .sort((a, b) => {
        if (!q) {
          return (
            CATEGORY_ORDER.indexOf(a.cmd.category) - CATEGORY_ORDER.indexOf(b.cmd.category)
          );
        }
        return b.score - a.score;
      });

    let lastCat: string | null = null;
    return filteredCmds.map((item) => {
      const showCategoryHeader = !q && item.cmd.category !== lastCat;
      lastCat = item.cmd.category;
      return {
        id: `cmd:${item.cmd.id}`,
        kind: 'command',
        command: item.cmd,
        showCategoryHeader,
      };
    });
  }, [mode, notes, query, commands]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, mode]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-row-idx="${selectedIndex}"]`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!open) return null;

  const executeRow = (row: PaletteRow | undefined) => {
    if (!row) return;
    if (row.kind === 'note' && row.note) {
      onSelectNote(row.note);
      onClose();
    } else if (row.kind === 'template' && row.note) {
      onInsertTemplate(row.note);
      onClose();
    } else if (row.kind === 'create' && row.createTitle) {
      onCreateNoteWithTitle(row.createTitle);
      onClose();
    } else if (row.kind === 'command' && row.command) {
      row.command.action();
      if (!row.command.keepOpen) onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (mode === 'templates') {
        onChangeMode('commands');
      } else {
        onClose();
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      onChangeMode(
        mode === 'notes' ? 'commands' : mode === 'commands' ? 'templates' : 'notes'
      );
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (rows.length ? (prev + 1) % rows.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (rows.length ? (prev - 1 + rows.length) % rows.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeRow(rows[selectedIndex]);
    }
  };

  const renderKeycaps = (shortcut: string) => (
    <div className="inline-flex items-center gap-1 shrink-0">
      {shortcut.split('+').map((part, idx) => (
        <kbd
          key={`${shortcut}-${idx}`}
          className="px-2 py-0.5 rounded-[8px] text-[10.5px] font-mono bg-white dark:bg-[#16171B] border border-black/[0.08] dark:border-white/[0.12] text-[#6C6C72] dark:text-[#9B9CA3] shadow-[0_1px_0_rgba(0,0,0,0.06)]"
        >
          {part}
        </kbd>
      ))}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[11vh] px-4 bg-[#18181A]/20 dark:bg-black/55 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === 'notes'
            ? 'Quick Switcher'
            : mode === 'templates'
            ? 'Insert Template'
            : 'Command Palette'
        }
        onKeyDown={handleKeyDown}
        className="frosted-modal pane-shadow w-full max-w-[680px] rounded-[26px] border border-white/80 dark:border-white/[0.08] overflow-hidden"
      >
        {/* Top search row */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.07]">
          <Search
            className="w-5 h-5 text-[#6C6C72] dark:text-[#9B9CA3] shrink-0"
            strokeWidth={1.5}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mode === 'notes'
                ? 'Jump to a note, filter by #tag, or create new…'
                : mode === 'templates'
                ? 'Choose a template from Templates/ to insert…'
                : 'Type a command or shortcut…'
            }
            className="flex-1 bg-transparent text-[16px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] dark:placeholder:text-[#65666D] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear query"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
          <div className="inline-flex items-center p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.04] dark:border-white/[0.06] shrink-0">
            <button
              type="button"
              onClick={() => onChangeMode('notes')}
              className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors ${
                mode === 'notes'
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                  : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
              }`}
            >
              Notes
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('commands')}
              className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors ${
                mode === 'commands'
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                  : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
              }`}
            >
              Commands
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('templates')}
              className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors ${
                mode === 'templates'
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                  : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
              }`}
            >
              Templates
            </button>
          </div>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[420px] overflow-y-auto p-2.5 space-y-0.5">
          {rows.length === 0 ? (
            <div className="py-12 text-center text-[14px] text-[#9A9AA1] dark:text-[#65666D]">
              {mode === 'templates'
                ? 'No templates found in Templates/. Create a note there to reuse it.'
                : `No matching ${mode === 'notes' ? 'notes' : 'commands'}.`}
            </div>
          ) : (
            rows.map((row, idx) => {
              const isSelected = idx === selectedIndex;

              if (row.kind === 'note' && row.note) {
                const folder = getFolderFromPath(row.note.path);
                const breadcrumb = folder ? folder.replace(/\//g, ' / ') : 'Root';
                return (
                  <button
                    key={row.id}
                    type="button"
                    data-row-idx={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeRow(row)}
                    className={`w-full flex items-start gap-3 px-3.5 py-2.5 rounded-[16px] text-left transition-colors ${
                      isSelected
                        ? 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]'
                        : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3]/70 dark:hover:bg-[#1E2025]/60'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                          : 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]'
                      }`}
                    >
                      <FileText className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-medium truncate">
                          {row.note.title}
                        </span>
                        <span className="text-[11px] text-[#9A9AA1] dark:text-[#65666D] truncate">
                          {breadcrumb}
                        </span>
                        {row.note.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[#D8E2D8]/60 dark:bg-[#003914]/70 text-[#006E2C] dark:text-[#5DDF7A]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                      {row.snippet && (
                        <div className="mt-0.5 text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                          {row.snippet}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 pt-0.5">
                      <span className="text-[11px] text-[#9A9AA1] dark:text-[#65666D]">
                        {formatRelativeTime(row.note.updatedAt)}
                      </span>
                      {isSelected && (
                        <CornerDownLeft
                          className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]"
                          strokeWidth={1.5}
                        />
                      )}
                    </div>
                  </button>
                );
              }

              if (row.kind === 'create' && row.createTitle) {
                return (
                  <button
                    key={row.id}
                    type="button"
                    data-row-idx={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeRow(row)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[16px] text-left transition-colors ${
                      isSelected
                        ? 'bg-[#D8E2D8]/70 dark:bg-[#003914]/60 text-[#005320] dark:text-[#C6FFC7]'
                        : 'text-[#006E2C] dark:text-[#5DDF7A] hover:bg-[#D8E2D8]/40 dark:hover:bg-[#003914]/40'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-[10px] inline-flex items-center justify-center bg-[#2FB858]/20 shrink-0">
                      <FilePlus2 className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0 text-[14px] font-medium truncate">
                      Create new note: &ldquo;{row.createTitle}&rdquo;
                    </div>
                    <kbd className="px-2 py-0.5 rounded-[8px] text-[10.5px] font-mono bg-white/80 dark:bg-[#16171B] text-[#005320] dark:text-[#C6FFC7]">
                      Enter
                    </kbd>
                  </button>
                );
              }

              if (row.kind === 'command' && row.command) {
                const Icon = row.command.icon;
                return (
                  <React.Fragment key={row.id}>
                    {row.showCategoryHeader && (
                      <div className="px-3.5 pt-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-[#9A9AA1] dark:text-[#65666D]">
                        {row.command.category}
                      </div>
                    )}
                    <button
                      type="button"
                      data-row-idx={idx}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => executeRow(row)}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[14px] text-left transition-colors ${
                        isSelected
                          ? 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]'
                          : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3]/70 dark:hover:bg-[#1E2025]/60'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                            : 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]'
                        }`}
                      >
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[14px] font-medium truncate">
                          {row.command.label}
                        </div>
                        <div className="text-[11px] text-[#9A9AA1] dark:text-[#65666D]">
                          {row.command.category}
                        </div>
                      </div>
                      {row.command.shortcut && renderKeycaps(row.command.shortcut)}
                    </button>
                  </React.Fragment>
                );
              }

              if (row.kind === 'template' && row.note) {
                return (
                  <button
                    key={row.id}
                    type="button"
                    data-row-idx={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeRow(row)}
                    className={`w-full flex items-start gap-3 px-3.5 py-2.5 rounded-[16px] text-left transition-colors ${
                      isSelected
                        ? 'bg-solar-mist/55 dark:bg-solar-amber/15 text-[#18181A] dark:text-[#F2F2F4]'
                        : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3]/70 dark:hover:bg-[#1E2025]/60'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                          : 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]'
                      }`}
                    >
                      <FileCode2 className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-medium truncate">
                          {row.note.title}
                        </span>
                        <span className="text-[11px] font-mono text-[#9A9AA1] dark:text-[#65666D]">
                          Templates/
                        </span>
                      </div>
                      {row.snippet && (
                        <div className="mt-0.5 text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                          {row.snippet}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 pt-1">
                      <span className="text-[11px] font-medium text-[#6C6C72] dark:text-[#9B9CA3]">
                        Insert
                      </span>
                      {isSelected && (
                        <CornerDownLeft
                          className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]"
                          strokeWidth={1.5}
                        />
                      )}
                    </div>
                  </button>
                );
              }

              return null;
            })
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-black/[0.05] dark:border-white/[0.06] text-[11.5px] text-[#9A9AA1] dark:text-[#65666D]">
          <div className="flex items-center gap-4">
            <span>
              <kbd className="font-mono px-1.5 py-0.5 rounded bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] mr-1">
                ↑↓
              </kbd>
              Navigate
            </span>
            <span>
              <kbd className="font-mono px-1.5 py-0.5 rounded bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] mr-1">
                Enter
              </kbd>
              Open
            </span>
            <span>
              <kbd className="font-mono px-1.5 py-0.5 rounded bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] mr-1">
                Tab
              </kbd>
              Switch mode
            </span>
          </div>
          <span>
            <kbd className="font-mono px-1.5 py-0.5 rounded bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] mr-1">
              Esc
            </kbd>
            {mode === 'templates' ? 'Back' : 'Close'}
          </span>
        </div>
      </div>
    </div>
  );
};
