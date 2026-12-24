import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, FileText, Search, X } from 'lucide-react';
import { compactDiffRows, computeLineDiff } from '../core/diff';
import { formatRelativeTime, getFolderFromPath } from '../core/parser';
import { NoteRecord, SnapshotRecord } from '../core/types';
import { PreferencesNav, SettingsSection } from './SettingsView';

interface TrashHistoryViewProps {
  notes: NoteRecord[];
  trashedNotes: NoteRecord[];
  snapshots: SnapshotRecord[];
  initialTab?: 'trash' | 'history';
  initialNoteId?: string | null;
  conflictCount?: number;
  pendingMcpCount?: number;
  onOpenSettingsSection?: (section: SettingsSection) => void;
  onRestoreNote: (id: string) => void;
  onDeletePermanently: (id: string) => void;
  onEmptyTrash: () => void;
  onRestoreSnapshot: (snapshotId: string) => void;
}

export const TrashHistoryView: React.FC<TrashHistoryViewProps> = ({
  notes,
  trashedNotes,
  snapshots,
  initialTab = 'trash',
  initialNoteId = null,
  conflictCount = 0,
  pendingMcpCount = 0,
  onOpenSettingsSection,
  onRestoreNote,
  onDeletePermanently,
  onEmptyTrash,
  onRestoreSnapshot,
}) => {
  const [tab, setTab] = useState<'trash' | 'history'>(initialTab);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [trashQuery, setTrashQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string>(
    initialNoteId || snapshots[0]?.noteId || notes[0]?.id || ''
  );
  const [selectedSnapId, setSelectedSnapId] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialNoteId) {
      setSelectedNoteId(initialNoteId);
      setSelectedSnapId(null);
    }
  }, [initialNoteId]);

  const filteredTrashed = useMemo(() => {
    const q = trashQuery.trim().toLowerCase();
    if (!q) return trashedNotes;
    return trashedNotes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.path.toLowerCase().includes(q)
    );
  }, [trashedNotes, trashQuery]);

  const noteSnapshots = useMemo(
    () =>
      snapshots
        .filter((s) => !selectedNoteId || s.noteId === selectedNoteId)
        .sort((a, b) => b.createdAt - a.createdAt),
    [snapshots, selectedNoteId]
  );

  const activeSnap =
    noteSnapshots.find((s) => s.id === selectedSnapId) ?? noteSnapshots[0] ?? null;

  const currentNote = activeSnap
    ? notes.find((n) => n.id === activeSnap.noteId)
    : undefined;

  const diffPreview = useMemo(() => {
    if (!activeSnap || !currentNote) return null;
    const res = computeLineDiff(activeSnap.content, currentNote.content);
    return { ...res, compact: compactDiffRows(res.rows, 2) };
  }, [activeSnap, currentNote]);

  return (
    <div className="flex-1 min-w-0 h-full flex gap-4 overflow-hidden">
      <PreferencesNav
        activeSection="backup"
        conflictCount={conflictCount}
        pendingMcpCount={pendingMcpCount}
        trashedCount={trashedNotes.length}
        onSelectSection={(sec) => {
          if (sec !== 'backup') onOpenSettingsSection?.(sec);
        }}
      />

      <div className="flex-1 min-w-0 h-full overflow-y-auto pr-1 pane-enter">
        <div className="flex flex-col gap-4 pb-8">
          {/* Top pill switch bar matching D12 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-full bg-white dark:bg-[#16171B] pane-shadow border border-white/80 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => setTab('trash')}
                className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                  tab === 'trash'
                    ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                Trash ({trashedNotes.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                  tab === 'history'
                    ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                Version History
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white dark:bg-[#16171B] px-3 py-1.5 text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] border border-white/80 dark:border-white/[0.06]">
                30-day retention
              </span>
              {trashedNotes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmEmpty(true)}
                  className="px-4 py-1.5 rounded-full text-[12px] font-medium bg-[#FFC2D6]/75 text-[#90003D] dark:bg-[#90003D]/55 dark:text-[#FFC2D6] hover:opacity-90"
                >
                  Empty Trash
                </button>
              )}
            </div>
          </div>

          {/* Recently Deleted Notes Card */}
          {tab === 'trash' && (
            <section className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[20px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                  Recently Deleted Notes
                </h2>
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3.5 py-1.5">
                    <Search className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
                    <input
                      type="text"
                      value={trashQuery}
                      onChange={(e) => setTrashQuery(e.target.value)}
                      placeholder="Search trash…"
                      aria-label="Search trashed notes"
                      className="w-[150px] bg-transparent text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
                    />
                    {trashQuery && (
                      <button
                        type="button"
                        onClick={() => setTrashQuery('')}
                        aria-label="Clear trash search"
                        className="text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                      >
                        <X className="w-3 h-3" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                  <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                    Auto-purged after 30 days
                  </span>
                </div>
              </div>

              {trashedNotes.length === 0 ? (
                <div className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] py-12 text-center text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                  Trash is empty. Deleted notes stay safely recoverable here.
                </div>
              ) : filteredTrashed.length === 0 ? (
                <div className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] py-10 text-center text-[13px] text-[#6C6C72] dark:text-[#9B9CA3]">
                  No trashed notes match &ldquo;{trashQuery}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredTrashed.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] px-4 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                            {n.title}.md
                          </span>
                          <span className="rounded-full bg-white dark:bg-[#16171B] px-2 py-0.5 text-[11px] text-[#6C6C72] dark:text-[#9B9CA3] shrink-0">
                            {getFolderFromPath(n.path) || 'Root'}/
                          </span>
                        </div>
                        <div className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] mt-0.5">
                          Deleted {n.deletedAt ? formatRelativeTime(n.deletedAt) : 'recently'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestoreNote(n.id)}
                          className="rounded-full bg-white dark:bg-[#16171B] px-3.5 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePermanently(n.id)}
                          title="Delete forever"
                          aria-label={`Delete ${n.title} permanently`}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-[#6C6C72] hover:text-[#BA1A1A] hover:bg-white/70 dark:hover:bg-[#16171B]"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Version History Preview Card (always visible underneath Trash or focused on History tab) */}
          <section className="bg-white dark:bg-[#16171B] pane-shadow rounded-[26px] border border-white/80 dark:border-white/[0.06] p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-[20px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4]">
                  Version History Preview
                </h2>
                <div className="relative inline-flex items-center">
                  <select
                    value={selectedNoteId}
                    onChange={(e) => {
                      setSelectedNoteId(e.target.value);
                      setSelectedSnapId(null);
                    }}
                    aria-label="Filter snapshots by note"
                    className="appearance-none inline-flex items-center rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-3.5 pr-8 py-1 font-mono text-[12px] text-[#18181A] dark:text-[#F2F2F4] outline-none cursor-pointer"
                  >
                    <option value="">All notes</option>
                    {notes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.path}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#6C6C72] pointer-events-none absolute right-2.5" strokeWidth={1.75} />
                </div>
              </div>

              {activeSnap && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('history')}
                    className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3.5 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4]"
                  >
                    Compare with Current
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreSnapshot(activeSnap.id)}
                    className="rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] px-4 py-1.5 text-[12px] font-medium hover:opacity-90"
                  >
                    Restore This Version
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Narrow Vertical Dotted Snapshot Timeline */}
              <div className="lg:col-span-5 relative flex flex-col max-h-[340px] overflow-y-auto pr-1">
                {noteSnapshots.length === 0 ? (
                  <div className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] py-8 text-center text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                    No snapshots saved for this note yet.
                  </div>
                ) : (
                  <div className="relative pl-5 flex flex-col gap-1.5">
                    <span
                      aria-hidden="true"
                      className="absolute left-[9px] top-4 bottom-4 border-l border-dotted border-[#9A9AA1]/60 dark:border-white/20"
                    />
                    {noteSnapshots.map((s, idx) => {
                      const active = activeSnap?.id === s.id;
                      const isPreMcp = s.reason === 'pre-mcp';
                      const isConflict = s.reason === 'conflict';
                      const dotColor = isPreMcp
                        ? 'bg-solar-amber ring-2 ring-solar-amber/25'
                        : isConflict
                        ? 'bg-rose-magenta ring-2 ring-rose-magenta/25'
                        : idx === 0
                        ? 'bg-emerald-vitality ring-2 ring-emerald-vitality/25'
                        : 'bg-[#9A9AA1]';
                      const reasonLabel = isPreMcp
                        ? 'Before MCP edit'
                        : isConflict
                        ? 'Conflict backup'
                        : idx === 0
                        ? 'Current'
                        : 'Auto-save';
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedSnapId(s.id)}
                          className={`relative w-full text-left px-3.5 py-2.5 rounded-[16px] flex flex-col gap-0.5 transition-colors ${
                            active
                              ? 'bg-[#F6F5F3] dark:bg-[#1E2025] ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
                              : 'hover:bg-[#F6F5F3]/70 dark:hover:bg-[#1E2025]/60'
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-full absolute -left-[15px] top-4 ${dotColor}`}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                              {reasonLabel}
                            </span>
                            <span className="text-[11px] text-[#6C6C72] dark:text-[#9B9CA3] shrink-0">
                              {formatRelativeTime(s.createdAt)}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                            {s.label || s.notePath}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Diff preview */}
              <div className="lg:col-span-7 rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 font-mono text-[12px] leading-relaxed overflow-x-auto max-h-[320px] overflow-y-auto">
                {!activeSnap ? (
                  <div className="py-10 text-center font-sans text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] inline-flex items-center gap-2 justify-center w-full">
                    <FileText className="w-4 h-4" strokeWidth={1.5} />
                    Select a snapshot to inspect changes.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between font-sans text-[12px] mb-3">
                      <span className="text-[#6C6C72] dark:text-[#9B9CA3]">
                        Comparing snapshot → current
                      </span>
                      {diffPreview && (
                        <span className="font-medium">
                          <span className="text-[#006E2C] dark:text-[#5DDF7A]">
                            +{diffPreview.additions} {diffPreview.additions === 1 ? 'addition' : 'additions'}
                          </span>
                          {' · '}
                          <span className="text-[#90003D] dark:text-[#FFC2D6]">
                            −{diffPreview.removals} {diffPreview.removals === 1 ? 'removal' : 'removals'}
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {diffPreview ? (
                        diffPreview.compact.map((row, idx) => {
                          if ('type' in row && row.type === 'ellipsis') {
                            return (
                              <div key={idx} className="px-2 py-0.5 text-[#9A9AA1] text-[11px]">
                                ···
                              </div>
                            );
                          }
                          const r = row as Exclude<typeof row, { type: 'ellipsis' }>;
                          const bg =
                            r.type === 'add'
                              ? 'bg-[#D8E2D8] text-[#005320] dark:bg-[#003914] dark:text-[#C6FFC7]'
                              : r.type === 'remove'
                              ? 'bg-[#FFC2D6]/65 text-[#90003D] dark:bg-[#90003D]/45 dark:text-[#FFC2D6]'
                              : 'text-[#18181A] dark:text-[#F2F2F4]';
                          return (
                            <div
                              key={idx}
                              className={`flex gap-2.5 px-2.5 py-1 rounded-[8px] ${bg}`}
                            >
                              <span className="w-8 text-right opacity-55 select-none shrink-0">
                                {r.type === 'remove'
                                  ? `−${r.leftLineNo ?? ''}`
                                  : r.type === 'add'
                                  ? `+${r.rightLineNo ?? ''}`
                                  : r.leftLineNo ?? r.rightLineNo ?? ''}
                              </span>
                              <span className="whitespace-pre-wrap break-words min-w-0">
                                {r.type === 'remove' ? r.leftText : r.rightText}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <pre className="whitespace-pre-wrap text-[#18181A] dark:text-[#F2F2F4]">
                          {activeSnap.content}
                        </pre>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Inline confirmation modal for Empty Trash */}
      {confirmEmpty && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-[#18181A]/25 dark:bg-black/60 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmEmpty(false);
          }}
        >
          <div className="frosted-modal pane-shadow w-full max-w-[400px] rounded-[26px] p-6 border border-white/80 dark:border-white/[0.08]">
            <h3 className="text-[18px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Empty Trash permanently?
            </h3>
            <p className="mt-2 text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
              {trashedNotes.length} notes and their saved snapshots will be permanently deleted.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmEmpty(false)}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEmpty(false);
                  onEmptyTrash();
                }}
                className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#BA1A1A] text-white"
              >
                Empty Trash
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
