import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsUp,
  Cpu,
  FileText,
  Folder,
  FolderPlus,
  GitFork,
  Kanban,
  LayoutGrid,
  Pin,
  Plus,
  Search,
  Settings,
  Table2,
  X,
} from 'lucide-react';
import { formatShortDate, getFolderFromPath } from '../core/parser';
import { removeChipFromQuery, VaultSearchEngine } from '../core/search';
import { ActiveView, NoteRecord, SavedDatabaseView, SidebarTab } from '../core/types';

interface LeftSidebarProps {
  notes: NoteRecord[];
  activeNoteId: string | null;
  activeView: ActiveView;
  sidebarTab: SidebarTab;
  searchQuery: string;
  searchMatchCase: boolean;
  searchRegex: boolean;
  searchTagFilter: string | null;
  searchPathFilter: string | null;
  searchFocusTrigger?: number;
  dailyIso: string;
  onChangeSidebarTab: (tab: SidebarTab) => void;
  onSelectNote: (note: NoteRecord, highlightTerm?: string, lineIndex?: number) => void;
  onNavigateView: (view: ActiveView) => void;
  onCreateNote: (folder?: string) => void;
  onMoveNoteToFolder: (noteId: string, folder: string) => void;
  onContextMenu: (e: React.MouseEvent, note: NoteRecord) => void;
  onSearchQueryChange: (q: string) => void;
  onToggleMatchCase: () => void;
  onToggleRegex: () => void;
  onSetTagFilter: (tag: string | null) => void;
  onSetPathFilter: (path: string | null) => void;
  onSelectDailyIso: (iso: string) => void;
  onOpenSettings: () => void;
  openTasksCount: number;
  totalEdges: number;
  savedDbViews: SavedDatabaseView[];
  activeDbViewId: string;
  onSelectDbView: (id: string) => void;
  onCreateDbView: () => void;
}

interface FolderNode {
  name: string;
  fullPath: string;
  folders: Map<string, FolderNode>;
  notes: NoteRecord[];
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  notes,
  activeNoteId,
  activeView,
  sidebarTab,
  searchQuery,
  searchMatchCase,
  searchRegex,
  searchTagFilter,
  searchPathFilter,
  searchFocusTrigger = 0,
  dailyIso,
  onChangeSidebarTab,
  onSelectNote,
  onNavigateView,
  onCreateNote,
  onMoveNoteToFolder,
  onContextMenu,
  onSearchQueryChange,
  onToggleMatchCase,
  onToggleRegex,
  onSetTagFilter,
  onSetPathFilter,
  onSelectDailyIso,
  onOpenSettings,
  openTasksCount,
  totalEdges,
  savedDbViews,
  activeDbViewId,
  onSelectDbView,
  onCreateDbView,
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    () => new Set(['Projects', 'Projects/Alpha', 'Daily', 'Knowledge', 'Meetings'])
  );
  const [sortAsc, setSortAsc] = useState(true);
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchEngineRef = useRef<VaultSearchEngine | null>(null);

  if (!searchEngineRef.current) {
    searchEngineRef.current = new VaultSearchEngine();
  }

  useEffect(() => {
    if (sidebarTab === 'search' && searchFocusTrigger > 0) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [sidebarTab, searchFocusTrigger]);

  // Build nested folder tree
  const rootTree = useMemo(() => {
    const root: FolderNode = { name: '', fullPath: '', folders: new Map(), notes: [] };
    const ensureFolder = (path: string) => {
      const parts = path.split('/').filter(Boolean);
      let curr = root;
      let acc = '';
      for (const p of parts) {
        acc = acc ? `${acc}/${p}` : p;
        if (!curr.folders.has(p)) {
          curr.folders.set(p, { name: p, fullPath: acc, folders: new Map(), notes: [] });
        }
        curr = curr.folders.get(p)!;
      }
      return curr;
    };

    customFolders.forEach((f) => ensureFolder(f));
    const sortedNotes = [...notes].sort((a, b) =>
      sortAsc ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title)
    );
    for (const note of sortedNotes) {
      const folderPath = getFolderFromPath(note.path);
      if (!folderPath) {
        root.notes.push(note);
      } else {
        ensureFolder(folderPath).notes.push(note);
      }
    }
    return root;
  }, [notes, sortAsc, customFolders]);

  // Hierarchical tag counts
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notes) {
      const seen = new Set<string>();
      for (const t of n.tags) {
        const parts = t.split('/');
        let acc = '';
        for (const p of parts) {
          acc = acc ? `${acc}/${p}` : p;
          if (!seen.has(acc)) {
            seen.add(acc);
            map.set(acc, (map.get(acc) ?? 0) + 1);
          }
        }
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes]);

  const pinnedNotes = useMemo(() => notes.filter((n) => n.pinned), [notes]);

  const dailyNotes = useMemo(
    () =>
      notes
        .filter((n) => n.path.startsWith('Daily/'))
        .sort((a, b) => b.title.localeCompare(a.title)),
    [notes]
  );

  // Instant MiniSearch full-text + operator search engine
  const searchResults = useMemo(() => {
    const engine = searchEngineRef.current!;
    engine.syncNotes(notes);
    return engine.search(searchQuery, {
      matchCase: searchMatchCase,
      useRegex: searchRegex,
      extraTag: searchTagFilter,
      extraPath: searchPathFilter,
    });
  }, [notes, searchQuery, searchMatchCase, searchRegex, searchTagFilter, searchPathFilter]);

  const toggleFolder = (path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim().replace(/^\/+|\/+$/g, '');
    if (cleaned) {
      setCustomFolders((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
      setExpandedFolders((prev) => new Set(prev).add(cleaned));
    }
    setNewFolderName('');
    setAddingFolder(false);
  };

  const renderFolder = (node: FolderNode, depth = 0): React.ReactNode => {
    const isExpanded = expandedFolders.has(node.fullPath);
    const isDragTarget = dragOverFolder === node.fullPath;
    return (
      <div key={node.fullPath} className="flex flex-col gap-0.5">
        <div
          onClick={() => toggleFolder(node.fullPath)}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverFolder(node.fullPath);
          }}
          onDragLeave={() => setDragOverFolder((cur) => (cur === node.fullPath ? null : cur))}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverFolder(null);
            const droppedId = e.dataTransfer.getData('text/lumina-note-id');
            if (droppedId) {
              onMoveNoteToFolder(droppedId, node.fullPath);
              setExpandedFolders((prev) => new Set(prev).add(node.fullPath));
            }
          }}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-full text-[13.5px] cursor-pointer transition-colors ${
            isDragTarget
              ? 'bg-emerald-mist/60 dark:bg-[#003914] text-[#003914] dark:text-[#C6FFC7]'
              : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]'
          }`}
        >
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#9A9AA1] shrink-0" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#9A9AA1] shrink-0" strokeWidth={1.5} />
          )}
          <Folder className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3] shrink-0" strokeWidth={1.5} />
          <span className="truncate flex-1">{node.name}</span>
        </div>

        {isExpanded && (
          <div className="flex flex-col gap-0.5">
            {Array.from(node.folders.values()).map((child) => renderFolder(child, depth + 1))}
            {node.notes.map((note) => {
              const active = note.id === activeNoteId && activeView === 'editor';
              return (
                <button
                  key={note.id}
                  type="button"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/lumina-note-id', note.id)}
                  onClick={() => onSelectNote(note)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onContextMenu(e, note);
                  }}
                  style={{ paddingLeft: `${(depth + 1) * 12 + 18}px` }}
                  className={`flex items-center gap-2 pr-3 py-1.5 rounded-full text-[13px] text-left transition-colors ${
                    active
                      ? 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] font-medium'
                      : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 opacity-75" strokeWidth={1.5} />
                  <span className="truncate">{note.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderHighlightedSnippet = (snippet: string) => {
    const terms = searchResults.highlightTerms;
    if (terms.length === 0) return snippet;
    try {
      const pattern = searchRegex
        ? `(${terms[0]})`
        : `(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`;
      const re = new RegExp(pattern, searchMatchCase ? 'g' : 'gi');
      const parts = snippet.split(re);
      return parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className="rounded px-0.5 bg-[#D8E2D8] dark:bg-[#003914] text-[#003914] dark:text-[#C6FFC7] font-medium"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        )
      );
    } catch {
      return snippet;
    }
  };

  const widthClass = sidebarTab === 'search' ? 'w-[300px]' : 'w-[244px]';

  return (
    <aside
      className={`${widthClass} shrink-0 bg-white dark:bg-[#16171B] rounded-[26px] p-4 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col justify-between gap-4 overflow-hidden transition-[width] duration-200 pane-enter`}
    >
      <div className="flex flex-col gap-3.5 min-h-0 flex-1 overflow-y-auto pr-0.5">

        {/* MODE: FILES */}
        {sidebarTab === 'files' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onCreateNote('Projects/Alpha')}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-1 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                >
                  <Plus className="w-3 h-3" strokeWidth={1.5} />
                  <span>Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddingFolder((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-1 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                >
                  <FolderPlus className="w-3 h-3" strokeWidth={1.5} />
                  <span>Folder</span>
                </button>
              </div>
              <div className="flex items-center gap-0.5 text-[#6C6C72] dark:text-[#9B9CA3]">
                <button
                  type="button"
                  onClick={() => setSortAsc((v) => !v)}
                  title={sortAsc ? 'Sort Z–A' : 'Sort A–Z'}
                  className="w-6 h-6 rounded-full hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] flex items-center justify-center"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedFolders(new Set())}
                  title="Collapse All"
                  className="w-6 h-6 rounded-full hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] flex items-center justify-center"
                >
                  <ChevronsUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {addingFolder && (
              <form onSubmit={handleAddFolder} className="flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name…"
                  className="w-full rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] border-0 px-3 py-1.5 text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] focus:outline-none focus:ring-1 focus:ring-[#18181A]/20 dark:focus:ring-white/20"
                />
              </form>
            )}

            {pinnedNotes.length > 0 && (
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-medium text-[#9A9AA1] dark:text-[#65666D] px-2.5 pb-0.5">
                  Pinned
                </span>
                {pinnedNotes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onSelectNote(note)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onContextMenu(e, note);
                    }}
                    className="flex items-center gap-2 rounded-full px-2.5 py-1.5 text-[13px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] text-left"
                  >
                    <Pin className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3] shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{note.title}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] font-medium text-[#9A9AA1] dark:text-[#65666D] px-2.5 pb-0.5">
                Vault
              </span>
              {Array.from(rootTree.folders.values()).map((f) => renderFolder(f, 0))}
              {rootTree.notes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/lumina-note-id', note.id)}
                  onClick={() => onSelectNote(note)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onContextMenu(e, note);
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-[13px] text-left ${
                    note.id === activeNoteId
                      ? 'bg-[#F6F5F3] dark:bg-[#1E2025] font-medium text-[#18181A] dark:text-[#F2F2F4]'
                      : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  <span className="truncate">{note.title}</span>
                </button>
              ))}
            </div>

            {tagCounts.length > 0 && (
              <div className="flex flex-col gap-0.5 pt-1">
                <span className="text-[11px] font-medium text-[#9A9AA1] dark:text-[#65666D] px-2.5 pb-0.5">
                  Tags
                </span>
                {tagCounts.slice(0, 12).map(([tag, count]) => {
                  const depth = tag.split('/').length - 1;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        onSetTagFilter(tag);
                        onChangeSidebarTab('search');
                        onNavigateView('search');
                      }}
                      style={{ paddingLeft: `${depth * 14 + 10}px` }}
                      className="flex items-center justify-between pr-2.5 py-1 rounded-full text-[12.5px] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] text-left"
                    >
                      <span
                        className={
                          depth > 0
                            ? 'text-[#6C6C72] dark:text-[#9B9CA3]'
                            : 'text-[#18181A] dark:text-[#F2F2F4]'
                        }
                      >
                        #{tag}
                      </span>
                      <span className="text-[11px] text-[#9A9AA1] tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* MODE: SEARCH (D3) */}
        {sidebarTab === 'search' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-2">
              <Search className="w-4 h-4 text-[#6C6C72] dark:text-[#9B9CA3] shrink-0" strokeWidth={1.5} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder='Search, tag:#work, task:open…'
                aria-label="Global search query"
                className="w-full bg-transparent border-0 p-0 text-[13px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] focus:outline-none focus:ring-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  aria-label="Clear search"
                  className="text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMatchCase}
                title="Match Case"
                aria-label="Match Case"
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] transition-colors ${
                  searchMatchCase
                    ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                Aa
              </button>
              <button
                type="button"
                onClick={onToggleRegex}
                title="Use Regular Expression"
                aria-label="Use Regular Expression"
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] transition-colors ${
                  searchRegex
                    ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                .*
              </button>
            </div>

            {searchResults.regexError && (
              <div className="rounded-[14px] bg-[#FFC2D6]/45 dark:bg-[#90003D]/35 px-3 py-2 text-[11.5px] font-mono text-[#90003D] dark:text-[#FFC2D6]">
                Regex error: {searchResults.regexError}
              </div>
            )}

            {/* Active Removable Filter Chips + Quick Operator Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {searchTagFilter && (
                <button
                  type="button"
                  onClick={() => onSetTagFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#D8E2D8]/70 dark:bg-[#003914] px-2.5 py-1 font-mono text-[11px] text-[#003914] dark:text-[#C6FFC7]"
                >
                  <span>tag:#{searchTagFilter}</span>
                  <X className="w-3 h-3" strokeWidth={1.75} />
                </button>
              )}

              {searchPathFilter && (
                <button
                  type="button"
                  onClick={() => onSetPathFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#C7D4DF]/60 dark:bg-[#1E2733] px-2.5 py-1 font-mono text-[11px] text-[#18181A] dark:text-[#F2F2F4]"
                >
                  <span>path:{searchPathFilter}</span>
                  <X className="w-3 h-3" strokeWidth={1.75} />
                </button>
              )}

              {searchResults.parsed.chips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onSearchQueryChange(removeChipFromQuery(searchQuery, chip.raw))}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.06] dark:border-white/[0.08] px-2.5 py-1 font-mono text-[11px] text-[#18181A] dark:text-[#F2F2F4]"
                >
                  <span>{chip.label}</span>
                  <X className="w-3 h-3 text-[#6C6C72]" strokeWidth={1.75} />
                </button>
              ))}

              {/* Quick operator starters when not yet active */}
              {!searchTagFilter && searchResults.parsed.tags.length === 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onSearchQueryChange(
                      searchQuery.trim() ? `${searchQuery.trim()} tag:#work` : 'tag:#work'
                    )
                  }
                  className="inline-flex items-center rounded-full bg-[#F6F5F3]/75 dark:bg-[#1E2025]/75 px-2.5 py-1 font-mono text-[10.5px] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  + tag:#work
                </button>
              )}
              {!searchPathFilter && searchResults.parsed.paths.length === 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onSearchQueryChange(
                      searchQuery.trim()
                        ? `${searchQuery.trim()} path:"Projects/"`
                        : 'path:"Projects/"'
                    )
                  }
                  className="inline-flex items-center rounded-full bg-[#F6F5F3]/75 dark:bg-[#1E2025]/75 px-2.5 py-1 font-mono text-[10.5px] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  + path:Projects/
                </button>
              )}
              {!searchResults.parsed.taskFilter && (
                <button
                  type="button"
                  onClick={() =>
                    onSearchQueryChange(
                      searchQuery.trim() ? `${searchQuery.trim()} task:open` : 'task:open'
                    )
                  }
                  className="inline-flex items-center rounded-full bg-[#F6F5F3]/75 dark:bg-[#1E2025]/75 px-2.5 py-1 font-mono text-[10.5px] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  + task:open
                </button>
              )}
            </div>

            <div className="flex items-baseline justify-between px-1">
              <div className="flex items-baseline gap-2">
                <span className="font-kpi text-[26px] leading-none font-bold text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                  {searchQuery.trim() || searchTagFilter || searchPathFilter
                    ? searchResults.totalMatches
                    : searchResults.items.length}
                </span>
                <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                  {searchQuery.trim() || searchTagFilter || searchPathFilter
                    ? `${searchResults.totalMatches === 1 ? 'match' : 'matches'} in ${searchResults.items.length} ${searchResults.items.length === 1 ? 'note' : 'notes'}`
                    : `${searchResults.items.length === 1 ? 'note' : 'notes'} indexed`}
                </span>
              </div>
              <span className="text-[11px] text-[#9A9AA1]">MiniSearch</span>
            </div>

            <div className="flex flex-col gap-2">
              {searchResults.items.map(({ note, matches, snippets, firstLineIndex }) => {
                const highlight = searchResults.highlightTerms[0];
                return (
                  <div
                    key={note.id}
                    className={`rounded-[16px] p-3 flex flex-col gap-1.5 transition-all ${
                      note.id === activeNoteId
                        ? 'bg-[#F6F5F3] dark:bg-[#1E2025] ring-1 ring-[#18181A]/15 dark:ring-white/15'
                        : 'bg-[#F6F5F3]/65 dark:bg-[#1E2025]/60 hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectNote(note, highlight, firstLineIndex)}
                      className="text-left flex flex-col gap-0.5 w-full"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                          {note.title}
                        </span>
                        {matches > 0 && (
                          <span className="rounded-full bg-white dark:bg-[#16171B] px-2 py-0.5 text-[10.5px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] tabular-nums shrink-0">
                            {matches}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#9A9AA1] dark:text-[#65666D]">
                        {getFolderFromPath(note.path).replace(/\//g, ' / ') || 'Root'}
                      </span>
                    </button>

                    <div className="flex flex-col gap-1">
                      {snippets.map((sn, sIdx) => (
                        <button
                          key={`${note.id}-sn-${sIdx}`}
                          type="button"
                          onClick={() => onSelectNote(note, highlight, sn.lineIndex)}
                          className="text-left rounded-[10px] px-2 py-1 -mx-1 hover:bg-white/80 dark:hover:bg-[#16171B]/80 text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] leading-relaxed line-clamp-2 transition-colors"
                        >
                          {renderHighlightedSnippet(sn.text)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {searchResults.items.length === 0 && (
                <div className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 text-center flex flex-col items-center gap-2.5 text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                  <p>
                    No matches found. Try <code className="font-mono">tag:#work</code> or{' '}
                    <code className="font-mono">task:open</code>.
                  </p>
                  <button
                    type="button"
                    onClick={() => onCreateNote()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] px-3.5 py-1.5 text-[12px] font-medium hover:opacity-90"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Create Note
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE: DAILY */}
        {sidebarTab === 'daily' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-medium text-[#9A9AA1] px-2.5">Recent Entries</span>
            {dailyNotes.map((dn) => {
              const active = dn.title === dailyIso;
              return (
                <button
                  key={dn.id}
                  type="button"
                  onClick={() => onSelectDailyIso(dn.title)}
                  className={`flex items-center justify-between rounded-full px-3 py-2 text-[13px] transition-colors ${
                    active
                      ? 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] font-medium'
                      : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{formatShortDate(dn.title)}</span>
                  </span>
                  {active && <span className="w-2 h-2 rounded-full bg-volt ring-1 ring-black/15" />}
                </button>
              );
            })}
          </div>
        )}

        {/* MODE: TASKS */}
        {sidebarTab === 'tasks' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[11.5px] font-medium text-[#9A9AA1] px-2.5">Sources</span>
            <button
              type="button"
              onClick={() => onNavigateView('tasks')}
              className="flex items-center justify-between rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-2 text-[13px] text-[#18181A] dark:text-[#F2F2F4]"
            >
              <span className="inline-flex items-center gap-2">
                <CheckSquare className="w-3.5 h-3.5" strokeWidth={1.5} />
                All Vault Tasks
              </span>
              <span className="text-[11.5px] text-[#6C6C72] tabular-nums">{openTasksCount}</span>
            </button>
            {notes
              .filter((n) => n.content.includes('- [ ]') || n.content.includes('- [x]'))
              .slice(0, 6)
              .map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => onSelectNote(n)}
                  className="flex items-center justify-between rounded-full px-3 py-1.5 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
                >
                  <span className="truncate">{n.title}</span>
                </button>
              ))}
          </div>
        )}

        {/* MODE: DB */}
        {sidebarTab === 'db' && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-2.5">
              <span className="text-[11.5px] font-medium text-[#9A9AA1]">Saved Views</span>
              <button
                type="button"
                onClick={onCreateDbView}
                title="Create new database view"
                aria-label="New database view"
                className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
            {savedDbViews.map((view) => {
              const isSelected = activeView === 'db' && view.id === activeDbViewId;
              const ViewIcon =
                view.layout === 'kanban'
                  ? Kanban
                  : view.layout === 'cards'
                  ? LayoutGrid
                  : Table2;
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => onSelectDbView(view.id)}
                  className={`flex items-center gap-2 rounded-full px-3 py-2 text-[13px] text-left transition-colors ${
                    isSelected
                      ? 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] font-medium'
                      : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
                  }`}
                >
                  <ViewIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                  <span className="truncate flex-1">{view.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onCreateDbView}
              className="mt-1 flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>New View</span>
            </button>
            <div className="h-px bg-[#E4E2E4]/60 dark:bg-white/[0.06] my-1" />
            <button
              type="button"
              onClick={() => onNavigateView('settings')}
              className="flex items-center gap-2 rounded-full px-3 py-2 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
            >
              <Cpu className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
              <span>MCP Agent Logs</span>
            </button>
          </div>
        )}

        {/* MODE: GRAPH */}
        {sidebarTab === 'graph' && (
          <div className="flex flex-col gap-2">
            <span className="text-[11.5px] font-medium text-[#9A9AA1] px-2.5">Clusters</span>
            {[
              { label: 'Projects', color: 'bg-emerald-vitality', count: notes.filter((n) => n.path.startsWith('Projects/')).length },
              { label: 'Daily Notes', color: 'bg-solar-amber', count: notes.filter((n) => n.path.startsWith('Daily/')).length },
              { label: 'MCP & Agents', color: 'bg-rose-magenta', count: notes.filter((n) => n.tags.some((t) => t.includes('mcp') || t.includes('agents'))).length },
              { label: 'Knowledge', color: 'bg-[#18181A] dark:bg-[#F2F2F4]', count: notes.filter((n) => !n.path.startsWith('Projects/') && !n.path.startsWith('Daily/')).length },
            ].map((cluster) => (
              <div key={cluster.label} className="flex items-center justify-between px-3 py-1.5 text-[13px]">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${cluster.color}`} />
                  <span className="text-[#18181A] dark:text-[#F2F2F4]">{cluster.label}</span>
                </div>
                <span className="text-[11.5px] text-[#6C6C72] tabular-nums">{cluster.count}</span>
              </div>
            ))}
            <button
              type="button"
              onClick={() => onNavigateView('graph')}
              className="mt-1 flex items-center justify-center gap-2 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] py-2 text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]"
            >
              <GitFork className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Focus Graph</span>
            </button>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="flex items-center justify-between pt-2.5 border-t border-[#E4E2E4]/60 dark:border-white/[0.06] px-1 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-vitality shrink-0" />
          <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] truncate tabular-nums">
            {sidebarTab === 'graph'
              ? `${notes.length} nodes · ${totalEdges} edges`
              : `IndexedDB · ${notes.length} notes`}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Vault settings"
          className="text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] shrink-0"
        >
          <Settings className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </footer>
    </aside>
  );
};
