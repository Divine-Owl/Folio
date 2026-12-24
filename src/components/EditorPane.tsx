import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  History,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pin,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  countWords,
  formatShortDate,
  getFolderFromPath,
  getReadingTimeMinutes,
  getTodayIso,
  parseFrontmatter,
  serializeFrontmatter,
  shiftIsoDate,
} from '../core/parser';
import { computeDailyStreak } from '../core/templates';
import {
  AttachmentRecord,
  EditorMode,
  FrontmatterMap,
  LineWidthOption,
  NoteRecord,
  ThemeMode,
} from '../core/types';
import { CodeMirrorEditor } from './CodeMirrorEditor';
import { MarkdownReader } from './MarkdownReader';
import { PropertiesPanel } from './PropertiesPanel';

interface EditorPaneProps {
  note: NoteRecord;
  notes: NoteRecord[];
  attachments: AttachmentRecord[];
  editorMode: EditorMode;
  editorFontSize?: number;
  editorLineWidth?: LineWidthOption;
  editorSpellCheck?: boolean;
  theme: ThemeMode;
  focusMode?: boolean;
  compact?: boolean;
  isDailyView?: boolean;
  highlightTerm?: string;
  scrollToLine?: number | null;
  scrollTrigger?: number;
  onChangeMode: (mode: EditorMode) => void;
  onToggleFocusMode?: () => void;
  onUpdateContent: (noteId: string, content: string) => void;
  onUpdateFrontmatter: (noteId: string, fm: FrontmatterMap) => void;
  onRenameNote: (noteId: string, newTitle: string) => void;
  onTogglePin: (noteId: string) => void;
  onOpenHistory: (note: NoteRecord) => void;
  onTrashNote: (noteId: string) => void;
  onClickWikiLink: (target: string) => void;
  onClickTag: (tag: string) => void;
  onToggleTaskLine: (noteId: string, absLineIndex: number) => void;
  onSimulateMcpEdit: (note: NoteRecord) => void;
  onChangeDailyDate?: (iso: string) => void;
  onUploadImage: (file: File) => Promise<AttachmentRecord | null>;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  note,
  notes,
  attachments,
  editorMode,
  editorFontSize = 15,
  editorLineWidth = 'standard',
  editorSpellCheck = true,
  theme,
  focusMode = false,
  compact = false,
  isDailyView = false,
  highlightTerm,
  scrollToLine = null,
  scrollTrigger = 0,
  onChangeMode,
  onToggleFocusMode,
  onUpdateContent,
  onUpdateFrontmatter,
  onRenameNote,
  onTogglePin,
  onOpenHistory,
  onTrashNote,
  onClickWikiLink,
  onClickTag,
  onToggleTaskLine,
  onSimulateMcpEdit,
  onChangeDailyDate,
  onUploadImage,
}) => {
  const [titleDraft, setTitleDraft] = useState(note.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitleDraft(note.title);
  }, [note.id, note.title]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const parsed = parseFrontmatter(note.content);
  const words = countWords(note.content);
  const mins = getReadingTimeMinutes(words);
  const folder = getFolderFromPath(note.path);
  const breadcrumb = folder ? `${folder.replace(/\//g, ' / ')} / ${note.title}` : note.title;

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== note.title) {
      onRenameNote(note.id, clean);
    } else {
      setTitleDraft(note.title);
    }
  };

  // In Live mode, edit body only (Properties Panel manages frontmatter); in Source mode, edit full raw content
  const editorValue = editorMode === 'source' ? note.content : parsed.body;
  const handleEditorChange = (nextVal: string) => {
    if (editorMode === 'source') {
      onUpdateContent(note.id, nextVal);
    } else {
      const merged =
        Object.keys(parsed.frontmatter).length > 0
          ? serializeFrontmatter(parsed.frontmatter, nextVal)
          : nextVal;
      onUpdateContent(note.id, merged);
    }
  };

  const dailyDateObj = isDailyView && /^\d{4}-\d{2}-\d{2}$/.test(note.title)
    ? (() => {
        const [y, m, d] = note.title.split('-').map(Number);
        return new Date(y, m - 1, d);
      })()
    : null;

  const dailyStreak = isDailyView && dailyDateObj
    ? computeDailyStreak(
        notes.filter((n) => n.path.startsWith('Daily/')).map((n) => n.title),
        getTodayIso(),
        note.title,
        14
      )
    : null;

  return (
    <main
      className={`flex-1 min-w-0 h-full bg-white dark:bg-[#16171B] rounded-[26px] ${
        compact ? 'p-6' : 'p-6 sm:p-8'
      } pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col justify-between gap-4 overflow-y-auto pane-enter`}
    >
      <div
        className={`flex flex-col gap-4 ${
          compact || editorLineWidth === 'full'
            ? 'w-full'
            : editorLineWidth === 'wide'
            ? 'max-w-[960px]'
            : 'max-w-[740px]'
        } mx-auto w-full`}
        style={{ fontSize: `${editorFontSize}px` }}
        spellCheck={editorSpellCheck}
      >
        {/* Top Breadcrumb + Actions */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] truncate">
            {breadcrumb}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePin(note.id)}
              title={note.pinned ? 'Unpin note' : 'Pin note'}
              aria-label="Pin note"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                note.pinned
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                  : 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
              }`}
            >
              <Pin className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => onOpenHistory(note)}
              title="Version history"
              aria-label="Version history"
              className="w-8 h-8 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
            >
              <History className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="More options"
                className="w-8 h-8 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
              >
                <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-10 z-40 w-52 frosted-pill rounded-[20px] p-1.5 border border-white/90 dark:border-white/[0.08] shadow-[0_18px_42px_rgba(18,18,20,0.12)] flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSimulateMcpEdit(note);
                    }}
                    className="flex items-center gap-2 rounded-full px-3 py-2 text-[12.5px] text-left text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-rose-magenta" strokeWidth={1.5} />
                    <span>Draft MCP Edit Proposal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigator.clipboard?.writeText(`[[${note.title}]]`);
                    }}
                    className="flex items-center gap-2 rounded-full px-3 py-2 text-[12.5px] text-left text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
                  >
                    <span>Copy [[{note.title}]]</span>
                  </button>
                  <div className="h-px bg-[#E4E2E4]/60 dark:bg-white/[0.08] my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTrashNote(note.id);
                    }}
                    className="flex items-center gap-2 rounded-full px-3 py-2 text-[12.5px] text-left text-rose-deep dark:text-rose-mid hover:bg-rose-mist/40 dark:hover:bg-rose-deep/25"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Move to Trash</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Optional D8 Daily Note Solar Wash Header */}
        {isDailyView && dailyDateObj && onChangeDailyDate ? (
          <section className="solar-wash-header rounded-[24px] p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onChangeDailyDate(shiftIsoDate(note.title, -1))}
                className="rounded-full bg-white/80 dark:bg-[#1E2025]/85 px-3 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-white dark:hover:bg-[#1E2025]"
              >
                ← Prev
              </button>

              <div className="flex items-center gap-3">
                <h1 className="font-display font-normal text-[24px] sm:text-[28px] tracking-[-0.7px] text-[#18181A] dark:text-[#F2F2F4]">
                  {dailyDateObj.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'short',
                    day: 'numeric',
                  })}
                </h1>
                <span className="font-kpi font-bold text-[24px] inline-flex items-center justify-center rounded-full bg-white/85 dark:bg-[#1E2025] px-3 py-1 text-[#18181A] dark:text-[#F2F2F4] tabular-nums shadow-sm">
                  {dailyDateObj.getDate()}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeDailyDate(getTodayIso())}
                  className="rounded-full bg-white/80 dark:bg-[#1E2025]/85 px-3 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-white dark:hover:bg-[#1E2025]"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDailyDate(shiftIsoDate(note.title, 1))}
                  className="rounded-full bg-white/80 dark:bg-[#1E2025]/85 px-3 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-white dark:hover:bg-[#1E2025]"
                >
                  Next →
                </button>
                <label className="w-8 h-8 rounded-full bg-white/80 dark:bg-[#1E2025]/85 flex items-center justify-center text-[#18181A] dark:text-[#F2F2F4] shadow-sm cursor-pointer">
                  <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <input
                    type="date"
                    value={note.title}
                    onChange={(e) => e.target.value && onChangeDailyDate(e.target.value)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-dotted border-[#18181A]/25 dark:border-white/20">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                <span>Daily entry · {formatShortDate(note.title)}</span>
                {dailyStreak && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/75 dark:bg-[#1E2025]/80 px-2.5 py-0.5 text-[11px] font-medium text-[#005320] dark:text-[#5DDF7A] tabular-nums">
                    Streak: {dailyStreak.streakCount}{' '}
                    {dailyStreak.streakCount === 1 ? 'day' : 'days'}
                  </span>
                )}
              </div>
              {dailyStreak && (
                <div className="flex items-center gap-1.5" aria-label="14-day writing streak">
                  {dailyStreak.days.map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => onChangeDailyDate(d.iso)}
                      title={`${d.iso}${d.hasNote ? ' · Entry exists' : ''}`}
                      aria-label={`Open daily note ${d.iso}`}
                      className={`rounded-full transition-transform hover:scale-125 ${
                        d.isSelected
                          ? 'w-2.5 h-2.5 bg-volt ring-2 ring-[#18181A]/35 dark:ring-white/40'
                          : d.isToday
                          ? 'w-2.5 h-2.5 bg-emerald-vitality ring-2 ring-[#18181A]/20 dark:ring-white/30'
                          : d.hasNote
                          ? 'w-2 h-2 bg-emerald-vitality'
                          : 'w-2 h-2 bg-[#18181A]/20 dark:bg-white/20'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          /* Airy Editable H1 Title (renaming auto-refactors [[wiki-links]]) */
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            aria-label="Note title"
            className={`font-display ${
              compact ? 'text-[28px] tracking-[-0.7px] font-normal' : 'text-[38px] tracking-[-1px] font-light'
            } leading-[1.15] text-[#18181A] dark:text-[#F2F2F4] bg-transparent border-0 p-0 focus:outline-none focus:ring-0 w-full`}
          />
        )}

        {/* Collapsible YAML Frontmatter Properties Panel */}
        {!compact && editorMode !== 'source' && !isDailyView && (
          <PropertiesPanel
            frontmatter={parsed.frontmatter}
            onChange={(fm) => onUpdateFrontmatter(note.id, fm)}
          />
        )}

        {/* CodeMirror 6 Editor OR Safe React Markdown Reader */}
        {editorMode === 'read' ? (
          <MarkdownReader
            content={note.content}
            notes={notes}
            attachments={attachments}
            theme={theme}
            highlightTerm={highlightTerm}
            scrollTrigger={scrollTrigger}
            onClickWikiLink={onClickWikiLink}
            onClickTag={onClickTag}
            onToggleTaskLine={(absIdx) => onToggleTaskLine(note.id, absIdx)}
          />
        ) : (
          <CodeMirrorEditor
            value={editorValue}
            mode={editorMode}
            theme={theme}
            notes={notes}
            attachments={attachments}
            highlightTerm={highlightTerm}
            scrollToLine={
              scrollToLine != null && editorMode === 'live'
                ? Math.max(0, scrollToLine - (note.content.split(/\r?\n/).length - parsed.body.split(/\r?\n/).length))
                : scrollToLine
            }
            scrollTrigger={scrollTrigger}
            onChange={handleEditorChange}
            onClickWikiLink={onClickWikiLink}
            onClickTag={onClickTag}
            onUploadImage={onUploadImage}
          />
        )}
      </div>

      {/* Bottom Status Pill Row */}
      <footer className="flex items-center justify-between gap-2 pt-3 border-t border-[#E4E2E4]/50 dark:border-white/[0.06] shrink-0">
        <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] tabular-nums">
          {words} words · {mins} min read
        </span>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] p-1">
            {(['live', 'source', 'read'] as EditorMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeMode(m)}
                className={`rounded-full px-3 py-1 text-[12px] font-medium capitalize transition-all ${
                  editorMode === m
                    ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {onToggleFocusMode && (
            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? 'Exit Focus Mode' : 'Focus Mode'}
              aria-label="Toggle focus mode"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                focusMode
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                  : 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
              }`}
            >
              {focusMode ? (
                <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
      </footer>
    </main>
  );
};
