import React, { useEffect, useMemo, useState } from 'react';
import { Check, FileText, GitMerge, X } from 'lucide-react';
import { compactDiffRows, computeLineDiff } from '../core/diff';
import { formatRelativeTime } from '../core/parser';
import { McpLogRecord, SyncConflictData } from '../core/types';

interface DiffReviewModalProps {
  log: McpLogRecord | null;
  conflict?: SyncConflictData | null;
  onClose: () => void;
  onApprove: (logId: string, overrideContent?: string) => void;
  onReject: (logId: string) => void;
  onOpenManualEdit: (targetPath: string) => void;
  onResolveConflictKeepMine?: (path: string) => void;
  onResolveConflictKeepCloud?: (path: string) => void;
  onResolveConflictKeepBoth?: (path: string) => void;
}

/**
 * Reusable D11 Frosted Diff & Conflict Modal matching the new Luminous Calm design:
 * - Sync Conflict mode (`Keep Mine`, `Keep Cloud`, `Keep Both (Save Conflict Copy)`)
 * - Agent Proposed Edit mode (`Reject`, `Edit Manually`, `Approve & Apply`)
 */
export const DiffReviewModal: React.FC<DiffReviewModalProps> = ({
  log,
  conflict,
  onClose,
  onApprove,
  onReject,
  onOpenManualEdit,
  onResolveConflictKeepMine,
  onResolveConflictKeepCloud,
  onResolveConflictKeepBoth,
}) => {
  const [view, setView] = useState<'split' | 'unified'>('split');

  const isConflictMode = Boolean(conflict);
  const originalContent = isConflictMode ? conflict!.localContent : log?.originalContent ?? '';
  const proposedContent = isConflictMode ? conflict!.remoteContent : log?.proposedContent ?? '';
  const targetPath = isConflictMode ? conflict!.path : log?.targetPath ?? '';

  const diff = useMemo(() => {
    if (!conflict && !log) return null;
    const res = computeLineDiff(originalContent, proposedContent);
    return { ...res, compact: compactDiffRows(res.rows, 2) };
  }, [conflict, log, originalContent, proposedContent]);

  const isOpen = Boolean(conflict || log);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if ((!conflict && !log) || !diff) return null;

  const isPending = isConflictMode || log?.status === 'pending';
  const leftLabel = isConflictMode ? 'Original · This Device' : 'Original · Local Vault';
  const rightLabel = isConflictMode
    ? 'Cloud · Google Drive'
    : `Proposed · ${log!.agentName}`;

  const linesSummary = `${diff.additions} ${diff.additions === 1 ? 'line' : 'lines'} added · ${diff.removals} ${diff.removals === 1 ? 'line' : 'lines'} removed`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18181A]/20 dark:bg-black/60 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isConflictMode ? 'Resolve Sync Conflict' : 'Review Proposed Edit'}
        className="frosted-modal pane-shadow w-full max-w-[1040px] max-h-[86vh] flex flex-col rounded-[28px] border border-white/85 dark:border-white/[0.08] overflow-hidden pane-enter"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 flex-1 min-w-0">
            <div
              className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 ${
                isConflictMode
                  ? 'bg-[#FFAC52]/35 text-[#783200] dark:bg-[#783200]/50 dark:text-[#FFB690]'
                  : 'bg-[#FFC2D6]/60 text-[#90003D] dark:bg-[#90003D]/50 dark:text-[#FFC2D6]'
              }`}
            >
              <GitMerge className="w-4 h-4" strokeWidth={1.75} />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[19px] font-medium tracking-[-0.4px] text-[#18181A] dark:text-[#F2F2F4] shrink-0">
                  {isConflictMode ? 'Resolve Sync Conflict' : 'Review Proposed Edit'}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-0.5 font-mono text-[11.5px] text-[#18181A] dark:text-[#F2F2F4] truncate max-w-[300px]">
                  <FileText className="w-3 h-3 text-[#6C6C72] shrink-0" strokeWidth={1.5} />
                  <span className="truncate">{targetPath}</span>
                </span>
              </div>

              <div className="flex items-center gap-2 mt-1 flex-wrap text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                    isConflictMode
                      ? 'bg-[#FFAC52]/35 text-[#783200] dark:bg-[#783200]/50 dark:text-[#FFB690]'
                      : 'bg-[#FFC2D6]/60 text-[#90003D] dark:bg-[#90003D]/50 dark:text-[#FFC2D6]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isConflictMode ? 'bg-solar-amber' : 'bg-rose-magenta'
                    }`}
                  />
                  {isConflictMode
                    ? 'Sync Conflict · Google Drive'
                    : `Agent Proposed Edit · ${log!.agentName}`}
                </span>
                <span className="truncate">
                  {linesSummary} ·{' '}
                  {formatRelativeTime(isConflictMode ? conflict!.detectedAt : log!.timestamp)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025]">
              <button
                type="button"
                onClick={() => setView('split')}
                className={`px-3.5 py-1 rounded-full text-[12px] font-medium transition-colors ${
                  view === 'split'
                    ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                Side-by-Side
              </button>
              <button
                type="button"
                onClick={() => setView('unified')}
                className={`px-3.5 py-1 rounded-full text-[12px] font-medium transition-colors ${
                  view === 'unified'
                    ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                    : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                }`}
              >
                Unified
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] inline-flex items-center justify-center text-[#6C6C72] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Diff Body */}
        <div className="flex-1 min-h-0 overflow-auto p-5 font-mono text-[12.5px] leading-relaxed bg-white/80 dark:bg-[#16171B]/80">
          {view === 'split' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1 text-[12px] font-sans text-[#6C6C72] dark:text-[#9B9CA3]">
                  <span>{leftLabel}</span>
                  <span className="font-mono text-[11px] opacity-75">local</span>
                </div>
                <div className="rounded-[18px] overflow-hidden border border-black/[0.06] dark:border-white/[0.07] bg-white dark:bg-[#0D0E11] p-2 space-y-0.5">
                  {diff.compact.map((row, idx) => {
                    if ('type' in row && row.type === 'ellipsis') {
                      return (
                        <div key={idx} className="px-3 py-1 text-[#9A9AA1] text-[11px]">
                          ···
                        </div>
                      );
                    }
                    const r = row as Exclude<typeof row, { type: 'ellipsis' }>;
                    const isRemoved = r.type === 'remove';
                    return (
                      <div
                        key={idx}
                        className={`flex gap-2.5 px-2.5 py-0.5 rounded-[8px] min-h-[24px] ${
                          isRemoved
                            ? 'bg-[#FFC2D6]/55 text-[#90003D] dark:bg-[#90003D]/40 dark:text-[#FFC2D6]'
                            : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                        }`}
                      >
                        <span className="w-8 text-right opacity-55 shrink-0 select-none">
                          {isRemoved && r.leftLineNo ? `−${r.leftLineNo}` : r.leftLineNo ?? ''}
                        </span>
                        <span className="whitespace-pre-wrap break-words min-w-0">
                          {r.type === 'add' ? '' : r.leftText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1 text-[12px] font-sans text-[#18181A] dark:text-[#F2F2F4]">
                  <span className="font-medium">{rightLabel}</span>
                  {!isConflictMode && (
                    <span className="rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2 py-0.5 font-mono text-[10.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                      #ai-edited
                    </span>
                  )}
                </div>
                <div className="rounded-[18px] overflow-hidden border border-black/[0.06] dark:border-white/[0.07] bg-white dark:bg-[#0D0E11] p-2 space-y-0.5">
                  {diff.compact.map((row, idx) => {
                    if ('type' in row && row.type === 'ellipsis') {
                      return (
                        <div key={idx} className="px-3 py-1 text-[#9A9AA1] text-[11px]">
                          ···
                        </div>
                      );
                    }
                    const r = row as Exclude<typeof row, { type: 'ellipsis' }>;
                    const isAdded = r.type === 'add';
                    return (
                      <div
                        key={idx}
                        className={`flex gap-2.5 px-2.5 py-0.5 rounded-[8px] min-h-[24px] ${
                          isAdded
                            ? 'bg-[#D8E2D8]/80 text-[#005320] dark:bg-[#003914]/75 dark:text-[#C6FFC7]'
                            : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                        }`}
                      >
                        <span className="w-8 text-right opacity-55 shrink-0 select-none">
                          {isAdded && r.rightLineNo ? `+${r.rightLineNo}` : r.rightLineNo ?? ''}
                        </span>
                        <span className="whitespace-pre-wrap break-words min-w-0">
                          {r.type === 'remove' ? '' : r.rightText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-[18px] overflow-hidden border border-black/[0.06] dark:border-white/[0.07] bg-white dark:bg-[#0D0E11] p-2 space-y-0.5">
              {diff.compact.map((row, idx) => {
                if ('type' in row && row.type === 'ellipsis') {
                  return (
                    <div key={idx} className="px-3 py-1 text-center text-[#9A9AA1] text-[11px]">
                      ··· unchanged lines ···
                    </div>
                  );
                }
                const r = row as Exclude<typeof row, { type: 'ellipsis' }>;
                return (
                  <div
                    key={idx}
                    className={`flex gap-3 px-3 py-0.5 rounded-[8px] ${
                      r.type === 'add'
                        ? 'bg-[#D8E2D8]/80 text-[#005320] dark:bg-[#003914]/75 dark:text-[#C6FFC7]'
                        : r.type === 'remove'
                        ? 'bg-[#FFC2D6]/55 text-[#90003D] dark:bg-[#90003D]/40 dark:text-[#FFC2D6]'
                        : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                    }`}
                  >
                    <span className="w-8 text-right opacity-50 shrink-0 select-none">
                      {r.leftLineNo ?? r.rightLineNo ?? ''}
                    </span>
                    <span className="w-3 select-none shrink-0">
                      {r.type === 'add' ? '+' : r.type === 'remove' ? '−' : ' '}
                    </span>
                    <span className="whitespace-pre-wrap break-words min-w-0">
                      {r.type === 'remove' ? r.leftText : r.rightText}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions matching D11 */}
        <div className="px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3 bg-white/75 dark:bg-[#16171B]/75">
          {isConflictMode && conflict ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] mr-1">
                  Sync Conflict:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResolveConflictKeepMine?.(conflict.path);
                    onClose();
                  }}
                  className="px-4 py-1.5 rounded-full text-[12.5px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                >
                  Keep Mine
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResolveConflictKeepCloud?.(conflict.path);
                    onClose();
                  }}
                  className="px-4 py-1.5 rounded-full text-[12.5px] font-medium bg-[#D8E2D8] text-[#005320] dark:bg-[#003914] dark:text-[#C6FFC7] hover:opacity-90"
                >
                  Keep Cloud
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResolveConflictKeepBoth?.(conflict.path);
                    onClose();
                  }}
                  className="px-4 py-1.5 rounded-full text-[12.5px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] hover:opacity-90"
                >
                  Keep Both (Save Conflict Copy)
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenManualEdit(targetPath);
                  onClose();
                }}
                className="px-4 py-1.5 rounded-full text-[12.5px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
              >
                Edit Manually
              </button>
            </>
          ) : isPending && log ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const merged = `${log.originalContent.trimEnd()}\n\n---\n### Proposed Additions\n${log.proposedContent.trim()}\n`;
                    onApprove(log.id, merged);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-full text-[12.5px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  Keep Both
                </button>
                <span className="text-[12px] text-[#9A9AA1] hidden sm:inline">
                  Pre-MCP snapshot saved automatically before applying.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onReject(log.id);
                    onClose();
                  }}
                  className="px-3.5 py-2 rounded-full text-[13px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenManualEdit(targetPath);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-full text-[13px] font-medium bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                >
                  Edit Manually
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApprove(log.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-[13px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] hover:opacity-90"
                >
                  <Check className="w-4 h-4" strokeWidth={2} />
                  Approve &amp; Apply
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
                {log?.status === 'applied' ? 'Applied to vault' : 'Rejected'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full text-[13px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]"
              >
                Close
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
