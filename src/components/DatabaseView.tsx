import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  Filter,
  Folder,
  Hash,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  enrichNoteForDb,
  filterAndSortDbRows,
  formatFilterChipLabel,
} from '../core/dbView';
import {
  formatRelativeTime,
  formatShortDate,
  getFolderFromPath,
} from '../core/parser';
import {
  DatabaseFilterOperator,
  DatabaseFilterRule,
  DatabaseSortKey,
  DatabaseViewMode,
  FrontmatterMap,
  NoteRecord,
  SavedDatabaseView,
} from '../core/types';

const STATUS_COLUMNS = ['Backlog', 'In Progress', 'Review', 'Done'] as const;
const PRIORITY_OPTIONS = ['High', 'P1', 'Medium', 'Low'] as const;
const FILTER_FIELDS = [
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'tags', label: 'Tags' },
  { key: 'owner', label: 'Owner' },
  { key: 'due', label: 'Due Date' },
  { key: 'folder', label: 'Folder' },
] as const;

const FILTER_OPERATORS: Array<{ key: DatabaseFilterOperator; label: string }> = [
  { key: '=', label: 'equals' },
  { key: '!=', label: 'is not' },
  { key: 'contains', label: 'contains' },
  { key: 'not_empty', label: 'is set' },
  { key: 'empty', label: 'is empty' },
];

const SORT_OPTIONS: Array<{ key: DatabaseSortKey; label: string }> = [
  { key: 'updatedAt', label: 'Updated' },
  { key: 'title', label: 'Title' },
  { key: 'status', label: 'Status' },
  { key: 'priority', label: 'Priority' },
  { key: 'due', label: 'Due Date' },
  { key: 'tasks', label: 'Tasks' },
];

interface DatabaseViewProps {
  notes: NoteRecord[];
  activeView: SavedDatabaseView;
  canDeleteView: boolean;
  onUpdateView: (patch: Partial<SavedDatabaseView>) => void;
  onDeleteView: (id: string) => void;
  onSelectNote: (note: NoteRecord) => void;
  onUpdateFrontmatter: (noteId: string, fm: FrontmatterMap) => void;
  onCreateNote: (params: { folder?: string; status?: string; tags?: string[] }) => void;
}

function statusPillClass(status: string): string {
  if (status === 'Done') {
    return 'bg-[#D8E2D8] text-[#005320] dark:bg-[#003914] dark:text-[#C6FFC7]';
  }
  if (status === 'In Progress') {
    return 'bg-[#D8E2D8]/80 text-[#005320] dark:bg-[#003914]/80 dark:text-[#5DDF7A]';
  }
  if (status === 'Review') {
    return 'bg-[#FFAC52]/32 text-[#783200] dark:bg-[#783200]/45 dark:text-[#FFB690]';
  }
  if (status === 'Archived') {
    return 'bg-[#E4E2E4]/70 text-[#6C6C72] dark:bg-[#303032] dark:text-[#9B9CA3]';
  }
  return 'bg-[#F6F5F3] text-[#6C6C72] dark:bg-[#1E2025] dark:text-[#9B9CA3]';
}

function statusDotColor(status: string): string {
  if (status === 'Done') return '#2FB858';
  if (status === 'In Progress') return '#FF7614';
  if (status === 'Review') return '#FF2E78';
  if (status === 'Archived') return '#9A9AA1';
  return '#6C6C72';
}

function priorityPillClass(priority: string): string {
  if (priority === 'High') {
    return 'bg-[#FFC2D6]/60 text-[#90003D] dark:bg-[#90003D]/45 dark:text-[#FFC2D6]';
  }
  if (priority === 'P1') {
    return 'bg-[#D8E2D8]/75 text-[#005320] dark:bg-[#003914]/75 dark:text-[#C6FFC7]';
  }
  return 'bg-[#F6F5F3] text-[#6C6C72] dark:bg-[#1E2025] dark:text-[#9B9CA3]';
}

function sourceDisplayLabel(source: string): string {
  if (!source || source === 'all') return 'All Notes';
  if (source.startsWith('folder:')) return `Folder: ${source.slice(7)}`;
  if (source.startsWith('tag:')) return `Tag: #${source.slice(4).replace(/^#/, '')}`;
  return source;
}

export const DatabaseView: React.FC<DatabaseViewProps> = ({
  notes,
  activeView,
  canDeleteView,
  onUpdateView,
  onDeleteView,
  onSelectNote,
  onUpdateFrontmatter,
  onCreateNote,
}) => {
  const [search, setSearch] = useState('');
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [newFilterField, setNewFilterField] = useState<string>('status');
  const [newFilterOp, setNewFilterOp] = useState<DatabaseFilterOperator>('!=');
  const [newFilterValue, setNewFilterValue] = useState<string>('Archived');
  const [addingTagNoteId, setAddingTagNoteId] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState('');
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);

  const nonTemplateNotes = useMemo(
    () => notes.filter((n) => !n.path.startsWith('Templates/')),
    [notes]
  );

  // Unique top-level & nested folders for source scope selector
  const sourceOptions = useMemo(() => {
    const folders = new Set<string>();
    const tags = new Set<string>();
    for (const n of nonTemplateNotes) {
      const f = getFolderFromPath(n.path);
      if (f) {
        const parts = f.split('/');
        folders.add(parts[0]);
        if (parts.length > 1) folders.add(f);
      }
      n.tags.forEach((t) => tags.add(t));
    }
    return {
      folders: Array.from(folders).sort(),
      tags: Array.from(tags).sort(),
    };
  }, [nonTemplateNotes]);

  const enrichedRows = useMemo(
    () => nonTemplateNotes.map(enrichNoteForDb),
    [nonTemplateNotes]
  );

  const filteredRows = useMemo(
    () =>
      filterAndSortDbRows(enrichedRows, {
        source: activeView.source,
        filters: activeView.filters,
        search,
        sortKey: activeView.sortKey,
        sortAsc: activeView.sortAsc,
      }),
    [enrichedRows, activeView.source, activeView.filters, search, activeView.sortKey, activeView.sortAsc]
  );

  const handleSortHeader = (key: DatabaseSortKey) => {
    if (activeView.sortKey === key) {
      onUpdateView({ sortAsc: !activeView.sortAsc });
    } else {
      onUpdateView({ sortKey: key, sortAsc: key === 'title' });
    }
  };

  const handleAddFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const needsValue = newFilterOp !== 'empty' && newFilterOp !== 'not_empty';
    if (needsValue && !newFilterValue.trim()) return;
    const rule: DatabaseFilterRule = {
      id: `flt_${Date.now().toString(36)}`,
      field: newFilterField,
      operator: newFilterOp,
      value: needsValue ? newFilterValue.trim() : '',
    };
    onUpdateView({ filters: [...activeView.filters, rule] });
    setFilterPopoverOpen(false);
  };

  const handleRemoveFilter = (id: string) => {
    onUpdateView({ filters: activeView.filters.filter((f) => f.id !== id) });
  };

  const handleCreateForView = (status?: string) => {
    const folder = activeView.source.startsWith('folder:')
      ? activeView.source.slice(7)
      : 'Projects';
    const tags = activeView.source.startsWith('tag:')
      ? [activeView.source.slice(4).replace(/^#/, '')]
      : undefined;
    onCreateNote({ folder, status: status ?? 'Backlog', tags });
  };

  const handleDropOnColumn = (col: string) => {
    if (!draggedNoteId) return;
    const target = notes.find((n) => n.id === draggedNoteId);
    if (target) {
      onUpdateFrontmatter(target.id, {
        ...target.frontmatter,
        status: col,
      });
    }
    setDraggedNoteId(null);
    setDragOverCol(null);
  };

  const handleAddTagToNote = (note: NoteRecord) => {
    const clean = tagDraft.trim().replace(/^#/, '');
    if (clean) {
      const existingRaw = note.frontmatter.tags;
      const existingList = Array.isArray(existingRaw)
        ? existingRaw.map(String)
        : typeof existingRaw === 'string' && existingRaw.trim()
        ? existingRaw.split(/[,\s]+/).filter(Boolean)
        : [];
      if (!existingList.includes(clean)) {
        onUpdateFrontmatter(note.id, {
          ...note.frontmatter,
          tags: [...existingList, clean],
        });
      }
    }
    setTagDraft('');
    setAddingTagNoteId(null);
  };

  const handleRemoveTagFromNote = (note: NoteRecord, tagToRemove: string) => {
    const existingRaw = note.frontmatter.tags;
    const existingList = Array.isArray(existingRaw)
      ? existingRaw.map(String)
      : typeof existingRaw === 'string' && existingRaw.trim()
      ? existingRaw.split(/[,\s]+/).filter(Boolean)
      : [];
    onUpdateFrontmatter(note.id, {
      ...note.frontmatter,
      tags: existingList.filter((t) => t !== tagToRemove),
    });
  };

  const searchPlaceholder =
    activeView.layout === 'kanban'
      ? 'Filter cards...'
      : activeView.layout === 'table'
      ? 'Filter rows...'
      : 'Filter notes...';

  return (
    <div className="flex-1 min-w-0 h-full bg-white dark:bg-[#16171B] rounded-[26px] pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col overflow-hidden pane-enter">
      {/* Header Bar matching D5a / D5b */}
      <header className="px-6 pt-5 pb-4 border-b border-black/[0.05] dark:border-white/[0.06] flex flex-col gap-3 shrink-0">
        {/* Top Row: Editable View Name + Source Scope + Layout Switcher + New Note */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0 flex-1">
            <input
              type="text"
              value={activeView.name}
              onChange={(e) => onUpdateView({ name: e.target.value })}
              aria-label="Database view name"
              className="font-display font-normal text-[26px] tracking-[-0.6px] text-[#18181A] dark:text-[#F2F2F4] bg-transparent border-0 p-0 focus:outline-none focus:ring-0 min-w-[160px] max-w-[340px]"
            />

            <div className="relative inline-flex items-center">
              {activeView.source.startsWith('tag:') ? (
                <Hash
                  className="w-3.5 h-3.5 text-[#6C6C72] pointer-events-none absolute left-3"
                  strokeWidth={1.6}
                />
              ) : (
                <Folder
                  className="w-3.5 h-3.5 text-[#6C6C72] pointer-events-none absolute left-3"
                  strokeWidth={1.6}
                />
              )}
              <select
                value={activeView.source}
                onChange={(e) => onUpdateView({ source: e.target.value })}
                aria-label="Source scope"
                className="appearance-none rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-8 pr-7 py-1 text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] outline-none cursor-pointer"
              >
                <option value="all">All Notes</option>
                <optgroup label="Folders">
                  {sourceOptions.folders.map((f) => (
                    <option key={`folder:${f}`} value={`folder:${f}`}>
                      Folder: {f}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Tags">
                  {sourceOptions.tags.map((t) => (
                    <option key={`tag:${t}`} value={`tag:${t}`}>
                      Tag: #{t}
                    </option>
                  ))}
                </optgroup>
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#9A9AA1] pointer-events-none absolute right-2.5"
                strokeWidth={1.75}
              />
            </div>

            {canDeleteView && (
              <button
                type="button"
                onClick={() => onDeleteView(activeView.id)}
                title="Delete saved view"
                aria-label={`Delete view ${activeView.name}`}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#9A9AA1] hover:text-[#BA1A1A] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Database layout"
              className="inline-flex items-center p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025]"
            >
              {(['table', 'kanban', 'cards'] as DatabaseViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={activeView.layout === mode}
                  onClick={() => onUpdateView({ layout: mode })}
                  className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium capitalize transition-all ${
                    activeView.layout === mode
                      ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                      : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleCreateForView('Backlog')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12.5px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] hover:opacity-90 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              New Note
            </button>
          </div>
        </div>

        {/* Bottom Controls Row: + Filter, Sort, Removable Chips, Inline Search Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 relative">
            {/* + Filter Builder */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setFilterPopoverOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors"
              >
                <Plus className="w-3 h-3" strokeWidth={1.75} />
                Filter
              </button>

              {filterPopoverOpen && (
                <form
                  onSubmit={handleAddFilter}
                  className="frosted-modal pane-shadow absolute left-0 top-10 z-30 w-[300px] rounded-[20px] p-3.5 border border-white/85 dark:border-white/[0.08] flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                      <Filter className="w-3.5 h-3.5" strokeWidth={1.5} />
                      Add filter rule (AND)
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilterPopoverOpen(false)}
                      aria-label="Close filter builder"
                      className="text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newFilterField}
                      onChange={(e) => setNewFilterField(e.target.value)}
                      aria-label="Filter field"
                      className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-1.5 text-[12px] text-[#18181A] dark:text-[#F2F2F4] outline-none"
                    >
                      {FILTER_FIELDS.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newFilterOp}
                      onChange={(e) => setNewFilterOp(e.target.value as DatabaseFilterOperator)}
                      aria-label="Filter operator"
                      className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-1.5 text-[12px] text-[#18181A] dark:text-[#F2F2F4] outline-none"
                    >
                      {FILTER_OPERATORS.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {newFilterOp !== 'empty' && newFilterOp !== 'not_empty' && (
                    <input
                      type="text"
                      value={newFilterValue}
                      onChange={(e) => setNewFilterValue(e.target.value)}
                      placeholder="Value (e.g. Archived, P1, #work)"
                      aria-label="Filter value"
                      className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3.5 py-1.5 text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
                    />
                  )}

                  <div className="flex justify-end gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setFilterPopoverOpen(false)}
                      className="px-3 py-1 rounded-full text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1 rounded-full text-[12px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]"
                    >
                      Apply
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Sort Selector */}
            <div className="inline-flex items-center rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-2.5 pr-1 py-0.5">
              <button
                type="button"
                onClick={() => onUpdateView({ sortAsc: !activeView.sortAsc })}
                title={activeView.sortAsc ? 'Sort descending' : 'Sort ascending'}
                aria-label="Toggle sort direction"
                className="text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] mr-1"
              >
                <ArrowUpDown className="w-3 h-3" strokeWidth={1.75} />
              </button>
              <select
                value={activeView.sortKey}
                onChange={(e) => onUpdateView({ sortKey: e.target.value as DatabaseSortKey })}
                aria-label="Sort by"
                className="bg-transparent text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] pr-2 py-1 outline-none cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    Sort: {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Removable AND Filter Chips */}
            {activeView.filters.map((rule) => (
              <button
                key={rule.id}
                type="button"
                onClick={() => handleRemoveFilter(rule.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium bg-[#D8E2D8]/85 text-[#005320] dark:bg-[#003914] dark:text-[#C6FFC7] hover:opacity-85 transition-opacity"
              >
                <span>{formatFilterChipLabel(rule)}</span>
                <X className="w-3 h-3" strokeWidth={2} />
              </button>
            ))}

            {activeView.filters.length === 0 && (
              <span className="text-[11.5px] text-[#9A9AA1] dark:text-[#65666D] pl-1 tabular-nums">
                {filteredRows.length} {filteredRows.length === 1 ? 'record' : 'records'} · {sourceDisplayLabel(activeView.source)}
              </span>
            )}
          </div>

          {/* Inline Search Pill */}
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#9A9AA1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Filter database items"
              className="pl-8 pr-3 py-1.5 w-[210px] rounded-full text-[12.5px] bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
            />
          </div>
        </div>
      </header>

      {/* Body Area */}
      <div className="flex-1 min-h-0 overflow-auto p-5">
        {/* KANBAN VIEW (D5a) */}
        {activeView.layout === 'kanban' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 h-full items-stretch">
            {STATUS_COLUMNS.map((col) => {
              const items = filteredRows.filter((i) => i.status === col);
              const isDropTarget = dragOverCol === col;
              return (
                <div
                  key={col}
                  data-kanban-col={col}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol(col);
                  }}
                  onDragLeave={() => {
                    if (dragOverCol === col) setDragOverCol(null);
                  }}
                  onDrop={() => handleDropOnColumn(col)}
                  className={`rounded-[22px] p-3 flex flex-col gap-2.5 min-h-[380px] transition-colors ${
                    isDropTarget
                      ? 'bg-[#D8E2D8]/65 dark:bg-[#003914]/45 ring-2 ring-[#2FB858]/45'
                      : 'bg-[#F6F5F3] dark:bg-[#1E2025]'
                  }`}
                >
                  {/* Column header with Doto count badge */}
                  <div className="flex items-center justify-between px-1.5 pt-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: statusDotColor(col) }}
                      />
                      <span className="text-[13.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                        {col}
                      </span>
                    </div>
                    <span className="font-kpi font-bold tabular-nums text-[20px] leading-none text-[#18181A] dark:text-[#F2F2F4]">
                      {items.length}
                    </span>
                  </div>

                  {/* Cards */}
                  <div className="flex-1 flex flex-col gap-2.5">
                    {items.map((item) => {
                      const pct =
                        item.taskTotal > 0
                          ? Math.round((item.taskDone / item.taskTotal) * 100)
                          : 0;
                      return (
                        <div
                          key={item.note.id}
                          draggable
                          data-kanban-card={item.note.title}
                          onDragStart={() => setDraggedNoteId(item.note.id)}
                          onDragEnd={() => {
                            setDraggedNoteId(null);
                            setDragOverCol(null);
                          }}
                          onClick={() => onSelectNote(item.note)}
                          className={`rounded-[18px] bg-white dark:bg-[#16171B] p-3.5 shadow-[0_4px_14px_rgba(18,18,20,0.035)] border border-white/80 dark:border-white/[0.06] cursor-grab active:cursor-grabbing hover:-translate-y-0.5 transition-all ${
                            draggedNoteId === item.note.id ? 'opacity-45 scale-[0.98]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: statusDotColor(item.status) }}
                            />
                            <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                              {item.due ? formatShortDate(item.due) : formatRelativeTime(item.note.updatedAt)}
                            </span>
                          </div>

                          <div className="mt-2 text-[14.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] leading-snug">
                            {item.note.title}
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {item.priority && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${priorityPillClass(
                                  item.priority
                                )}`}
                              >
                                {item.priority}
                              </span>
                            )}
                            {item.note.tags.slice(0, 2).map((tag) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-full text-[11px] bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>

                          {item.taskTotal > 0 && (
                            <div className="mt-3 flex items-center gap-2.5">
                              <div className="flex-1 h-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor:
                                      pct === 100 ? '#2FB858' : statusDotColor(item.status),
                                  }}
                                />
                              </div>
                              <span className="text-[11px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] tabular-nums shrink-0">
                                {item.taskDone}/{item.taskTotal}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Pinned + Add card pill */}
                  <button
                    type="button"
                    onClick={() => handleCreateForView(col)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-full bg-white dark:bg-[#16171B] text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] shadow-[0_2px_8px_rgba(18,18,20,0.03)] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Add card
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* TABLE VIEW (D5b) */}
        {activeView.layout === 'table' && (
          <div className="rounded-[20px] bg-[#F6F5F3]/55 dark:bg-[#1E2025]/55 overflow-hidden border border-black/[0.04] dark:border-white/[0.05]">
            <div className="overflow-x-auto max-h-full">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-[#F6F5F3] dark:bg-[#1E2025]">
                  <tr className="border-b border-black/[0.06] dark:border-white/[0.07] text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3]">
                    {(
                      [
                        ['title', 'Title'],
                        ['status', 'Status'],
                        ['priority', 'Priority'],
                      ] as Array<[DatabaseSortKey, string]>
                    ).map(([key, label]) => (
                      <th key={key} className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortHeader(key)}
                          className="inline-flex items-center gap-1 hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                        >
                          {label}
                          <ArrowUpDown className="w-3 h-3 opacity-50" strokeWidth={1.5} />
                        </button>
                      </th>
                    ))}
                    <th className="px-4 py-3 whitespace-nowrap">Tags</th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('due')}
                        className="inline-flex items-center gap-1 hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                      >
                        Due Date
                        <ArrowUpDown className="w-3 h-3 opacity-50" strokeWidth={1.5} />
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('tasks')}
                        className="inline-flex items-center gap-1 hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                      >
                        Tasks
                        <ArrowUpDown className="w-3 h-3 opacity-50" strokeWidth={1.5} />
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSortHeader('updatedAt')}
                        className="inline-flex items-center gap-1 hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                      >
                        Updated
                        <ArrowUpDown className="w-3 h-3 opacity-50" strokeWidth={1.5} />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.05] text-[13.5px] bg-white/80 dark:bg-[#16171B]/80">
                  {filteredRows.map((item) => (
                    <tr
                      key={item.note.id}
                      className="hover:bg-[#F6F5F3]/75 dark:hover:bg-[#1E2025]/70 transition-colors"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectNote(item.note)}
                          className="text-left font-medium text-[#18181A] dark:text-[#F2F2F4] hover:text-[#006E2C] dark:hover:text-[#5DDF7A] transition-colors"
                        >
                          {item.note.title}
                        </button>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={item.status}
                          onChange={(e) =>
                            onUpdateFrontmatter(item.note.id, {
                              ...item.note.frontmatter,
                              status: e.target.value,
                            })
                          }
                          aria-label={`Status for ${item.note.title}`}
                          className={`px-3 py-1 rounded-full text-[12px] font-medium outline-none cursor-pointer ${statusPillClass(
                            item.status
                          )}`}
                        >
                          {STATUS_COLUMNS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                          <option value="Archived">Archived</option>
                          {!STATUS_COLUMNS.includes(item.status as (typeof STATUS_COLUMNS)[number]) &&
                            item.status !== 'Archived' && (
                              <option value={item.status}>{item.status}</option>
                            )}
                        </select>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <select
                          value={item.priority}
                          onChange={(e) =>
                            onUpdateFrontmatter(item.note.id, {
                              ...item.note.frontmatter,
                              priority: e.target.value,
                            })
                          }
                          aria-label={`Priority for ${item.note.title}`}
                          className={`px-2.5 py-1 rounded-full text-[12px] font-medium outline-none cursor-pointer ${priorityPillClass(
                            item.priority
                          )}`}
                        >
                          {PRIORITY_OPTIONS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1 min-w-[140px]">
                          {item.note.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3]"
                            >
                              #{tag}
                              <button
                                type="button"
                                onClick={() => handleRemoveTagFromNote(item.note, tag)}
                                aria-label={`Remove tag ${tag}`}
                                className="hover:text-[#BA1A1A]"
                              >
                                <X className="w-2.5 h-2.5" strokeWidth={2} />
                              </button>
                            </span>
                          ))}
                          {addingTagNoteId === item.note.id ? (
                            <input
                              ref={tagInputRef}
                              autoFocus
                              type="text"
                              value={tagDraft}
                              onChange={(e) => setTagDraft(e.target.value)}
                              onBlur={() => handleAddTagToNote(item.note)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddTagToNote(item.note);
                                } else if (e.key === 'Escape') {
                                  setTagDraft('');
                                  setAddingTagNoteId(null);
                                }
                              }}
                              placeholder="tag"
                              className="w-20 rounded-full bg-white dark:bg-[#0D0E11] px-2 py-0.5 text-[11px] outline-none ring-1 ring-black/15 dark:ring-white/20"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setAddingTagNoteId(item.note.id);
                                setTagDraft('');
                              }}
                              aria-label={`Add tag to ${item.note.title}`}
                              className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
                            >
                              <Plus className="w-3 h-3" strokeWidth={1.75} />
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] cursor-pointer hover:text-[#18181A] dark:hover:text-[#F2F2F4]">
                          <input
                            type="date"
                            value={item.due}
                            onChange={(e) =>
                              onUpdateFrontmatter(item.note.id, {
                                ...item.note.frontmatter,
                                due: e.target.value,
                              })
                            }
                            aria-label={`Due date for ${item.note.title}`}
                            className="bg-transparent text-[12.5px] outline-none cursor-pointer w-[114px]"
                          />
                        </label>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] tabular-nums">
                        {item.taskTotal > 0 ? `${item.taskDone}/${item.taskTotal}` : '—'}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                        {formatRelativeTime(item.note.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredRows.length === 0 && (
              <div className="py-14 text-center text-[13.5px] text-[#9A9AA1] dark:text-[#65666D] bg-white/70 dark:bg-[#16171B]/70">
                No notes match the current source and filters.
              </div>
            )}
          </div>
        )}

        {/* CARDS GRID VIEW */}
        {activeView.layout === 'cards' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRows.map((item) => (
              <button
                key={item.note.id}
                type="button"
                onClick={() => onSelectNote(item.note)}
                className="text-left rounded-[22px] bg-[#F6F5F3] dark:bg-[#1E2025] p-5 border border-black/[0.03] dark:border-white/[0.05] hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(18,18,20,0.06)] transition-all flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${statusPillClass(
                      item.status
                    )}`}
                  >
                    {item.status}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${priorityPillClass(
                      item.priority
                    )}`}
                  >
                    {item.priority}
                  </span>
                </div>

                <h3 className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4] leading-snug">
                  {item.note.title}
                </h3>

                <p className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] line-clamp-2 leading-relaxed">
                  {item.excerpt}
                </p>

                <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1 min-w-0">
                    {item.note.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full text-[10.5px] bg-white dark:bg-[#16171B] text-[#6C6C72] dark:text-[#9B9CA3]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <span className="text-[11px] text-[#9A9AA1] dark:text-[#65666D] tabular-nums shrink-0">
                    {item.due ? formatShortDate(item.due) : formatRelativeTime(item.note.updatedAt)}
                  </span>
                </div>
              </button>
            ))}
            {filteredRows.length === 0 && (
              <div className="col-span-full py-14 text-center text-[13.5px] text-[#9A9AA1] dark:text-[#65666D]">
                No notes match the current source and filters.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
