import React, { useRef } from 'react';
import {
  ArrowUpRight,
  Check,
  FileText,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { ActiveView, McpLogRecord, NoteRecord, ParsedTask } from '../core/types';
import { formatRelativeTime, getFolderFromPath } from '../core/parser';

interface VaultHomeProps {
  userName: string;
  notes: NoteRecord[];
  tasks: ParsedTask[];
  mcpLogs: McpLogRecord[];
  pendingEdit: McpLogRecord | null;
  linkedTodayCount: number;
  lastSyncedAt: number;
  onNavigateView: (view: ActiveView) => void;
  onSelectNote: (note: NoteRecord) => void;
  onToggleTask: (task: ParsedTask) => void;
  onImportFiles: (files: FileList) => void;
  onReviewPendingMcp: (log: McpLogRecord) => void;
  onOpenSettings: () => void;
  onCreateDailyToday: () => void;
  onTriggerSync: () => void;
  onCreateNote?: () => void;
}

export const VaultHome: React.FC<VaultHomeProps> = ({
  userName,
  notes,
  tasks,
  mcpLogs,
  pendingEdit,
  linkedTodayCount,
  lastSyncedAt,
  onNavigateView,
  onSelectNote,
  onToggleTask,
  onImportFiles,
  onReviewPendingMcp,
  onOpenSettings,
  onCreateDailyToday,
  onTriggerSync,
  onCreateNote,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const now = new Date();
  const dayNum = now.getDate();
  const dayLabel = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const openTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);
  const focusTasks = tasks.slice(0, 3);
  const totalWords = notes.reduce((acc, n) => acc + n.wordCount, 0);
  const healthScore = Math.min(
    99,
    Math.max(72, Math.round(78 + (notes.filter((n) => n.links.length > 0).length / Math.max(1, notes.length)) * 20))
  );
  const recentNotes = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2);
  const activePendingCount = mcpLogs.filter((l) => l.status === 'pending').length;

  // Deterministic 30-day activity dots
  const timelineDots = [
    0, 1, 2, 0, 3, 2, 1, 3, 0, 4, 3, 3, 1, 2, 0, 3, 4, 3, 2, 0, 3, 3, 5, 3, 2, 4, 3, 3, 3,
  ];

  const completionBars = 5;
  const filledBars =
    tasks.length === 0 ? 0 : Math.round((completedTasks.length / tasks.length) * completionBars);

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 pane-enter">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".md,.markdown,.txt,.zip"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Main Bento Dashboard */}
      <main className="flex-1 flex flex-col gap-4 overflow-y-auto pb-2">
        {notes.length === 0 && (
          <section className="rounded-[28px] bg-white dark:bg-[#16171B] pane-shadow border border-white/80 dark:border-white/[0.06] p-8 sm:p-10 flex flex-col items-center text-center gap-4 my-4">
            <div className="w-12 h-12 rounded-full bg-emerald-mist/60 dark:bg-emerald-deep/40 flex items-center justify-center">
              <FileText className="w-5 h-5 text-emerald-deep dark:text-emerald-mid" strokeWidth={1.5} />
            </div>
            <div className="max-w-[440px] space-y-1.5">
              <h2 className="text-[24px] font-normal tracking-[-0.5px] text-[#18181A] dark:text-[#F2F2F4]">
                Your calm knowledge vault is ready
              </h2>
              <p className="text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3] leading-relaxed">
                Start with a fresh Markdown note, import an existing folder of notes, or connect Google Drive to sync across devices.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onCreateNote?.() ?? onNavigateView('editor')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] px-5 py-2.5 text-[13px] font-medium hover:opacity-90"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                New Note
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] px-5 py-2.5 text-[13px] font-medium hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
              >
                Import Folder
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-mist/60 dark:bg-emerald-deep/40 text-emerald-deep dark:text-emerald-mid px-5 py-2.5 text-[13px] font-medium hover:opacity-90"
              >
                Connect Google Drive
              </button>
            </div>
          </section>
        )}

        {/* Editorial Header + 3 Dot-Matrix KPIs + 30-day Dotted Timeline */}
        <section className="flex flex-col gap-3 px-2 pt-1">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <h1 className="font-display font-light text-[34px] sm:text-[40px] leading-[1.14] tracking-[-1px] text-[#18181A] dark:text-[#F2F2F4] text-balance">
              {greeting}, {userName}
            </h1>

            <div className="flex flex-col lg:items-end gap-2">
              <div className="flex flex-wrap items-center gap-6 sm:gap-10">
                <button
                  type="button"
                  onClick={() => onNavigateView('editor')}
                  className="flex items-baseline gap-2 group"
                >
                  <span className="font-kpi font-bold text-[28px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                    {notes.length}
                  </span>
                  <span className="text-[12.5px] font-medium text-[#18181A]/75 dark:text-[#9B9CA3] group-hover:underline">
                    Notes
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateView('graph')}
                  className="flex items-baseline gap-2 group"
                >
                  <span className="font-kpi font-bold text-[28px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                    {linkedTodayCount}
                  </span>
                  <span className="text-[12.5px] font-medium text-[#18181A]/75 dark:text-[#9B9CA3] group-hover:underline">
                    Linked today
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    pendingEdit ? onReviewPendingMcp(pendingEdit) : onNavigateView('settings')
                  }
                  className="flex items-baseline gap-2 group"
                >
                  <span className="font-kpi font-bold text-[28px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                    {activePendingCount}
                  </span>
                  <span className="text-[12.5px] font-medium text-[#18181A]/75 dark:text-[#9B9CA3] group-hover:underline">
                    Pending edits
                  </span>
                </button>
              </div>

              {/* Dotted horizontal 30-day activity timeline */}
              <div className="flex items-center gap-1" aria-label="30-day activity timeline">
                <span className="text-[11.5px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] mr-1">
                  30d
                </span>
                {timelineDots.map((level, i) => (
                  <span
                    key={i}
                    className={`w-1.5 h-1.5 rounded-full ${
                      level === 0
                        ? 'bg-[#18181A]/15 dark:bg-white/15'
                        : level === 1
                        ? 'bg-[#18181A]/35 dark:bg-white/30'
                        : level === 2
                        ? 'bg-emerald-vitality/65'
                        : level === 3
                        ? 'bg-emerald-vitality'
                        : level === 4
                        ? 'bg-solar-amber/85'
                        : 'bg-rose-magenta/85'
                    }`}
                  />
                ))}
                <span
                  className="w-2 h-2 rounded-full bg-volt ring-2 ring-[#18181A]/20 dark:ring-volt/30"
                  title="Today"
                />
              </div>
            </div>
          </div>

          {/* Centered Frosted Floating Pill */}
          <div className="flex justify-center pt-0.5">
            <div className="frosted-pill inline-flex items-center gap-3 rounded-full border border-white/85 dark:border-white/[0.08] px-4 py-2 shadow-[0_8px_24px_rgba(18,18,20,0.05)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
              <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                ↗ Vault library · {totalWords.toLocaleString()} words across {notes.length} notes
              </span>
              <div className="flex items-end gap-1 h-4" aria-hidden="true">
                <span className="w-1.5 h-2 rounded-full bg-emerald-vitality" />
                <span className="w-1.5 h-3 rounded-full bg-emerald-mid" />
                <span className="w-1.5 h-2.5 rounded-full bg-solar-amber" />
                <span className="w-1.5 h-3.5 rounded-full bg-solar-glow" />
                <span className="w-1.5 h-4 rounded-full bg-rose-magenta" />
                <span className="w-1.5 h-3 rounded-full bg-emerald-vitality" />
                <span className="w-1.5 h-4 rounded-full bg-volt ring-1 ring-[#18181A]/20" />
              </div>
            </div>
          </div>
        </section>

        {/* Upper Asymmetric Bento Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* 1. Large Left Card (Emerald Vitality): Vault Health */}
          <article
            onClick={() => onNavigateView('graph')}
            className="lg:col-span-4 card-emerald rounded-[28px] p-6 pane-shadow border border-white/80 dark:border-white/[0.08] flex flex-col justify-between min-h-[296px] cursor-pointer group transition-transform duration-150 hover:-translate-y-0.5"
          >
            <header className="flex items-start justify-between">
              <div>
                <span className="text-[13px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                  Vault Health
                </span>
                <p className="text-[14px] text-[#18181A]/80 dark:text-[#F2F2F4]/80 mt-0.5">
                  All indexed locally
                </p>
              </div>
              <button
                type="button"
                aria-label="Vault health details"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigateView('graph');
                }}
                className="w-9 h-9 rounded-full bg-white/75 dark:bg-[#1E2025]/75 backdrop-blur-md border border-white/40 dark:border-white/[0.08] flex items-center justify-center text-[#18181A] dark:text-[#F2F2F4] group-hover:bg-white dark:group-hover:bg-[#1E2025] transition-colors"
              >
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </header>

            <div className="my-4">
              <div className="flex items-baseline gap-2">
                <span className="font-kpi font-bold text-[52px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                  {healthScore}
                </span>
                <span className="text-[12.5px] font-medium text-[#18181A]/80 dark:text-[#F2F2F4]/80">
                  / 100 index score
                </span>
              </div>
            </div>

            {/* Dot-matrix bar histogram across bottom */}
            <div className="flex items-end justify-between gap-1 h-12 pt-2" aria-label="Vault health histogram">
              {[20, 28, 24, 36, 32, 40, 28, 44, 36, 48, 40, 48].map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${h}px`, opacity: 0.25 + (i / 11) * 0.75 }}
                  className="w-2 rounded-full bg-[#18181A] dark:bg-emerald-mid"
                />
              ))}
            </div>
          </article>

          {/* 2. Large Center Card (Solar Amber Mist): Daily Focus */}
          <article className="lg:col-span-5 card-solar rounded-[28px] p-6 pane-shadow border border-white/80 dark:border-white/[0.08] flex flex-col justify-between min-h-[296px]">
            <header className="flex items-start justify-between">
              <button
                type="button"
                onClick={onCreateDailyToday}
                className="flex items-center gap-3 text-left group"
              >
                <span className="font-kpi font-bold text-[48px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                  {dayNum}
                </span>
                <div>
                  <h2 className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4] group-hover:underline">
                    Daily Focus
                  </h2>
                  <p className="text-[12.5px] text-[#18181A]/80 dark:text-[#F2F2F4]/80">
                    {dayLabel}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('tasks')}
                aria-label="Open Tasks"
                title="View all tasks"
                className="w-9 h-9 rounded-full bg-white/75 dark:bg-[#1E2025]/75 backdrop-blur-md border border-white/40 dark:border-white/[0.08] flex items-center justify-center text-[#18181A] dark:text-[#F2F2F4] hover:bg-white dark:hover:bg-[#1E2025] transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </header>

            <div className="flex flex-col gap-2 my-3">
              {focusTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onToggleTask(task)}
                  className="flex items-center justify-between gap-3 rounded-[16px] bg-white/70 dark:bg-[#1E2025]/80 backdrop-blur-md border border-white/40 dark:border-white/[0.06] px-4 py-2.5 text-left hover:bg-white/90 dark:hover:bg-[#1E2025] transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                          : 'border border-[#18181A]/40 dark:border-white/35 bg-white/50 dark:bg-[#16171B]/60'
                      }`}
                    >
                      {task.completed && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                    </span>
                    <span
                      className={`text-[13.5px] text-[#18181A] dark:text-[#F2F2F4] truncate ${
                        task.completed ? 'line-through opacity-65' : ''
                      }`}
                    >
                      {task.text}
                    </span>
                  </div>
                  <span
                    className={`text-[11.5px] font-medium shrink-0 ${
                      task.completed
                        ? 'text-[#18181A]/75 dark:text-[#F2F2F4]/70'
                        : 'rounded-full bg-white/85 dark:bg-[#16171B] px-2.5 py-0.5 text-[#18181A] dark:text-[#F2F2F4]'
                    }`}
                  >
                    {task.completed ? 'Done' : task.dueDate ? 'Scheduled' : 'Today'}
                  </span>
                </button>
              ))}
              {focusTasks.length === 0 && (
                <div className="rounded-[16px] bg-white/60 dark:bg-[#1E2025]/60 px-4 py-4 text-[13px] text-[#18181A]/75 dark:text-[#9B9CA3] text-center">
                  All clear for today. Add a task in Tasks view.
                </div>
              )}
            </div>

            {/* Subtle Horizontal Tick Ruler at Bottom */}
            <div className="flex items-center justify-between border-t border-dotted border-[#18181A]/30 dark:border-white/20 pt-2.5 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              <span>9 AM</span>
              <span className="w-px h-2 bg-[#18181A]/30 dark:bg-white/25" />
              <span>12 PM</span>
              <span className="w-px h-2 bg-[#18181A]/30 dark:bg-white/25" />
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-volt ring-1 ring-[#18181A]/20" />
                <span>Now</span>
              </span>
              <span className="w-px h-2 bg-[#18181A]/30 dark:bg-white/25" />
              <span>6 PM</span>
            </div>
          </article>

          {/* 3. Tall Right Stack (2 cards) */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            {/* Import Notes Card */}
            <article className="flex-1 bg-white dark:bg-[#16171B] rounded-[28px] p-5 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col justify-between min-h-[140px]">
              <header className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Import Notes
                  </h2>
                  <p className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] mt-0.5 tabular-nums">
                    Local Vault · {notes.length} files
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Import markdown files"
                  title="Import .md files"
                  className="w-9 h-9 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] flex items-center justify-center text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </header>

              {/* Stacked paper sheets illustration */}
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center pt-2 cursor-pointer"
                aria-hidden="true"
              >
                <div className="relative w-32 h-14 flex items-center justify-center">
                  <div className="absolute w-24 h-11 rounded-[14px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-[#E4E2E4] dark:border-white/[0.06] -rotate-6 -translate-x-2" />
                  <div className="absolute w-24 h-11 rounded-[14px] bg-white dark:bg-[#16171B] border border-[#E4E2E4] dark:border-white/[0.08] rotate-3 translate-x-2 shadow-sm" />
                  <div className="relative w-24 h-11 rounded-[14px] bg-white dark:bg-[#1E2025] border border-[#E4E2E4] dark:border-white/[0.1] shadow-[0_4px_12px_rgba(18,18,20,0.06)] flex items-center justify-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
                    <span className="font-mono text-[12px] text-[#18181A] dark:text-[#F2F2F4]">.md</span>
                  </div>
                </div>
              </div>
            </article>

            {/* Rose-Magenta Pulse Card: Local MCP Bridge */}
            <article
              onClick={() =>
                pendingEdit ? onReviewPendingMcp(pendingEdit) : onNavigateView('settings')
              }
              className="flex-1 card-rose rounded-[28px] p-5 pane-shadow border border-white/80 dark:border-white/[0.08] flex flex-col justify-between min-h-[140px] cursor-pointer group transition-transform duration-150 hover:-translate-y-0.5"
            >
              <header className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                    Local MCP Bridge
                  </h2>
                  <p className="text-[12px] text-[#18181A]/85 dark:text-[#F2F2F4]/85 mt-0.5">
                    {activePendingCount > 0
                      ? `${activePendingCount} Pending Diff Review`
                      : '2 Agents Ready'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Open MCP settings"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSettings();
                  }}
                  className="w-9 h-9 rounded-full bg-white/75 dark:bg-[#1E2025]/75 backdrop-blur-md border border-white/40 dark:border-white/[0.08] flex items-center justify-center text-[#18181A] dark:text-[#F2F2F4] shrink-0 group-hover:bg-white dark:group-hover:bg-[#1E2025] transition-colors"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </header>

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11.5px] font-medium rounded-full bg-white/80 dark:bg-[#1E2025]/85 dark:border dark:border-white/[0.08] px-3 py-1 text-[#18181A] dark:text-[#F2F2F4]">
                  Claude Code · Cursor
                </span>
                <div className="relative w-12 h-12 flex items-center justify-center" aria-hidden="true">
                  <span className="mcp-ripple absolute inset-0 rounded-full border border-white/50 dark:border-rose-mid/40" />
                  <span className="absolute inset-2 rounded-full border border-white/75 dark:border-rose-mid/70" />
                  <span className="w-3 h-3 rounded-full bg-volt shadow-[0_0_12px_rgba(226,245,27,0.6)]" />
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* Bottom Row: 3 Clean Floating Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Recent Notes */}
          <article className="lg:col-span-5 bg-white dark:bg-[#16171B] rounded-[28px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between">
              <h2 className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                Recent Notes
              </h2>
              <button
                type="button"
                onClick={() => onNavigateView('editor')}
                className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-1 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
              >
                See All
              </button>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {recentNotes.map((rn, idx) => (
                <button
                  key={rn.id}
                  type="button"
                  onClick={() => onSelectNote(rn)}
                  className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 flex flex-col justify-between gap-2 text-left hover:bg-[#ECEAE7] dark:hover:bg-[#262930] transition-colors"
                >
                  <div>
                    <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                      {getFolderFromPath(rn.path).replace(/\//g, ' / ') || 'Vault'}
                    </span>
                    <h3 className="text-[14.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] mt-0.5 truncate">
                      {rn.title}
                    </h3>
                  </div>
                  <svg className="w-full h-5" viewBox="0 0 120 20" fill="none" aria-hidden="true">
                    <path
                      d={
                        idx === 0
                          ? 'M2 16 C22 14, 34 6, 52 9 C70 12, 86 4, 118 5'
                          : 'M2 14 C25 10, 45 15, 65 8 C85 3, 100 10, 118 4'
                      }
                      stroke={idx === 0 ? '#2FB858' : '#FF7614'}
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              ))}
            </div>
          </article>

          {/* Open Tasks */}
          <article className="lg:col-span-3 bg-white dark:bg-[#16171B] rounded-[28px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between">
              <h2 className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                Open Tasks
              </h2>
              <button
                type="button"
                onClick={() => onNavigateView('tasks')}
                className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-1 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
              >
                See All
              </button>
            </header>

            <div className="flex items-baseline gap-2">
              <span className="font-kpi font-bold text-[48px] leading-none text-[#18181A] dark:text-[#F2F2F4] tabular-nums">
                {openTasks.length}
              </span>
              <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                across vault
              </span>
            </div>

            <div className="flex items-center gap-1.5" aria-label="Task completion progress">
              {Array.from({ length: completionBars }).map((_, i) => (
                <span
                  key={i}
                  className={`h-2 flex-1 rounded-full ${
                    i < filledBars
                      ? 'bg-emerald-vitality'
                      : 'bg-[#F6F5F3] dark:bg-[#1E2025]'
                  }`}
                />
              ))}
            </div>
          </article>

          {/* Storage / Drive Sync */}
          <article className="lg:col-span-4 bg-white dark:bg-[#16171B] rounded-[28px] p-6 pane-shadow border border-white/80 dark:border-white/[0.06] flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between">
              <h2 className="text-[16px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                Google Drive Sync
              </h2>
              <button
                type="button"
                onClick={onTriggerSync}
                aria-label="Refresh Drive sync"
                className="w-9 h-9 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] flex items-center justify-center text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors"
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </header>

            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[12px] rounded-full bg-[#D8E2D8] dark:bg-[#003914] text-[#003914] dark:text-[#C6FFC7] px-3 py-1">
                IndexedDB · Local-first
              </span>
              <span className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                {formatRelativeTime(lastSyncedAt)}
              </span>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E4E2E4]/60 dark:border-white/[0.06]">
              <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                Exportable ZIP backup ready
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3 py-1 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
              >
                See All
              </button>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
};
