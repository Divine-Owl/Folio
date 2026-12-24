import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Link2, Sparkles } from 'lucide-react';
import {
  extractHeadings,
  formatRelativeTime,
  formatShortDate,
} from '../core/parser';
import { formatLocalIsoDate } from '../core/templates';
import {
  BacklinkMention,
  InspectorTab,
  McpLogRecord,
  NoteRecord,
} from '../core/types';

interface RightInspectorProps {
  activeNote: NoteRecord;
  notes: NoteRecord[];
  mcpLogs: McpLogRecord[];
  inspectorTab: InspectorTab;
  isDailyView?: boolean;
  onChangeTab: (tab: InspectorTab) => void;
  onSelectNote: (note: NoteRecord) => void;
  onClickWikiLink: (target: string) => void;
  onLinkUnlinkedMention: (sourceNoteId: string, targetTitle: string) => void;
  onReviewMcpLog: (log: McpLogRecord) => void;
  onSelectDailyIso?: (iso: string) => void;
  onSimulateMcpEdit: (note: NoteRecord) => void;
}

export const RightInspector: React.FC<RightInspectorProps> = ({
  activeNote,
  notes,
  mcpLogs,
  inspectorTab,
  isDailyView = false,
  onChangeTab,
  onSelectNote,
  onClickWikiLink,
  onLinkUnlinkedMention,
  onReviewMcpLog,
  onSelectDailyIso,
  onSimulateMcpEdit,
}) => {
  const [graphDepth, setGraphDepth] = useState(2);
  const [calMonth, setCalMonth] = useState<{ year: number; month: number }>(() => {
    const m = activeNote.title.match(/^(\d{4})-(\d{2})-\d{2}$/);
    if (m) return { year: Number(m[1]), month: Number(m[2]) };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });

  useEffect(() => {
    const m = activeNote.title.match(/^(\d{4})-(\d{2})-\d{2}$/);
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      setCalMonth((prev) => (prev.year === y && prev.month === mo ? prev : { year: y, month: mo }));
    }
  }, [activeNote.title]);

  // Backlinks: linked mentions + unlinked mentions
  const { linkedMentions, unlinkedMentions } = useMemo(() => {
    const linked: BacklinkMention[] = [];
    const unlinked: BacklinkMention[] = [];
    const titleLower = activeNote.title.toLowerCase();

    for (const other of notes) {
      if (other.id === activeNote.id) continue;
      const lines = other.content.split(/\r?\n/);
      const isLinked = other.links.some((l) => l.toLowerCase() === titleLower);

      if (isLinked) {
        const hitLine = lines.findIndex((l) =>
          l.toLowerCase().includes(`[[${titleLower}`)
        );
        const snippet =
          hitLine >= 0
            ? lines[hitLine].trim().slice(0, 120)
            : other.content.slice(0, 120);
        linked.push({ sourceNote: other, snippet, lineIndex: hitLine, linked: true });
      } else if (titleLower.length >= 4) {
        const hitLine = lines.findIndex((l) => l.toLowerCase().includes(titleLower));
        if (hitLine >= 0) {
          unlinked.push({
            sourceNote: other,
            snippet: lines[hitLine].trim().slice(0, 90),
            lineIndex: hitLine,
            linked: false,
          });
        }
      }
    }
    return { linkedMentions: linked, unlinkedMentions: unlinked };
  }, [activeNote, notes]);

  const outline = useMemo(() => extractHeadings(activeNote.content), [activeNote.content]);

  // Local 1-2 hop graph
  const localGraph = useMemo(() => {
    const nodeMap = new Map<string, NoteRecord>();
    nodeMap.set(activeNote.id, activeNote);
    const edges: Array<[string, string]> = [];

    const addNeighbors = (n: NoteRecord, hop: number) => {
      if (hop > graphDepth) return;
      for (const other of notes) {
        if (other.id === n.id) continue;
        const connected =
          n.links.some((l) => l.toLowerCase() === other.title.toLowerCase()) ||
          other.links.some((l) => l.toLowerCase() === n.title.toLowerCase());
        if (connected) {
          if (!nodeMap.has(other.id)) {
            nodeMap.set(other.id, other);
            if (hop < graphDepth) addNeighbors(other, hop + 1);
          }
          const key = [n.id, other.id].sort().join('::');
          if (!edges.some(([a, b]) => [a, b].sort().join('::') === key)) {
            edges.push([n.id, other.id]);
          }
        }
      }
    };

    addNeighbors(activeNote, 1);
    const others = Array.from(nodeMap.values()).filter((n) => n.id !== activeNote.id).slice(0, 6);
    const positions = new Map<string, { x: number; y: number; color: string }>();
    positions.set(activeNote.id, { x: 110, y: 74, color: '#18181A' });

    const palette = ['#B8D98C', '#FFAC52', '#C7D4DF', '#FFC2D6', '#62D46E', '#FF70A2'];
    others.forEach((n, idx) => {
      const angle = (idx / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 4;
      const rx = 74;
      const ry = 48;
      positions.set(n.id, {
        x: Math.round(110 + Math.cos(angle) * rx),
        y: Math.round(74 + Math.sin(angle) * ry),
        color: palette[idx % palette.length],
      });
    });

    return {
      nodes: [activeNote, ...others],
      edges: edges.filter(([a, b]) => positions.has(a) && positions.has(b)),
      positions,
    };
  }, [activeNote, notes, graphDepth]);

  const activePendingLog = mcpLogs.find(
    (l) => l.status === 'pending' && l.targetPath === activeNote.path
  );

  // Mini month calendar for D8 Daily Note View
  const dailyDateSet = useMemo(
    () => new Set(notes.filter((n) => n.path.startsWith('Daily/')).map((n) => n.title)),
    [notes]
  );

  const renderDailyCalendar = () => {
    const todayIso = formatLocalIsoDate(new Date());
    const activeIso = /^\d{4}-\d{2}-\d{2}$/.test(activeNote.title)
      ? activeNote.title
      : todayIso;
    const { year, month } = calMonth;
    const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Mon=0

    const cells: React.ReactNode[] = [];
    for (let b = 0; b < firstWeekday; b++) {
      cells.push(<div key={`blank-${b}`} />);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSelected = iso === activeIso;
      const isToday = iso === todayIso;
      const hasNote = dailyDateSet.has(iso);
      cells.push(
        <button
          key={iso}
          type="button"
          onClick={() => onSelectDailyIso?.(iso)}
          className={`flex flex-col items-center py-1 rounded-full text-[11.5px] transition-colors ${
            isSelected
              ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] font-medium'
              : isToday
              ? 'bg-solar-mist/70 dark:bg-solar-amber/20 text-[#18181A] dark:text-[#F2F2F4] font-medium'
              : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-white dark:hover:bg-[#16171B]'
          }`}
        >
          <span>{d}</span>
          {hasNote ? (
            <span
              className={`w-1 h-1 rounded-full ${
                isSelected ? 'bg-volt' : 'bg-emerald-vitality'
              }`}
            />
          ) : (
            <span className="w-1 h-1" />
          )}
        </button>
      );
    }

    return (
      <div className="flex flex-col gap-4">
        <section className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 flex flex-col gap-3">
          <header className="flex items-center justify-between">
            <span className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              {monthLabel}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  const prev = new Date(year, month - 2, 1);
                  setCalMonth({ year: prev.getFullYear(), month: prev.getMonth() + 1 });
                }}
                className="w-6 h-6 rounded-full bg-white dark:bg-[#16171B] flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  const next = new Date(year, month, 1);
                  setCalMonth({ year: next.getFullYear(), month: next.getMonth() + 1 });
                }}
                className="w-6 h-6 rounded-full bg-white dark:bg-[#16171B] flex items-center justify-center text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
              >
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </header>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((wd, i) => (
              <span key={i} className="text-[11px] font-medium text-[#9A9AA1] pb-1">
                {wd}
              </span>
            ))}
            {cells}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <span className="text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
            Linked Today ({activeNote.links.length})
          </span>
          {activeNote.links.slice(0, 4).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onClickWikiLink(l)}
              className="rounded-[14px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3 text-left flex flex-col gap-0.5 hover:bg-[#ECEAE7] dark:hover:bg-[#262930]"
            >
              <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                [[{l}]]
              </span>
              <span className="text-[11px] text-[#6C6C72] dark:text-[#9B9CA3]">
                {formatShortDate(activeNote.title)}
              </span>
            </button>
          ))}
        </section>
      </div>
    );
  };

  if (isDailyView) {
    return (
      <aside className="w-[280px] shrink-0 bg-white dark:bg-[#16171B] rounded-[26px] p-4 pane-shadow border border-white/80 dark:border-white/[0.06] overflow-y-auto hidden xl:flex flex-col gap-4">
        {renderDailyCalendar()}
      </aside>
    );
  }

  return (
    <aside className="w-[300px] shrink-0 bg-white dark:bg-[#16171B] rounded-[26px] p-4 pane-shadow border border-white/80 dark:border-white/[0.06] hidden xl:flex flex-col gap-4 overflow-y-auto">
      {/* Segmented Pill Tabs */}
      <div
        role="tablist"
        aria-label="Inspector tabs"
        className="flex items-center justify-between gap-0.5 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] p-1 shrink-0"
      >
        {(['backlinks', 'outline', 'graph', 'agent'] as InspectorTab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={inspectorTab === t}
            onClick={() => onChangeTab(t)}
            className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-medium capitalize transition-all ${
              inspectorTab === t
                ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Pending MCP banner when active note has a proposal */}
      {activePendingLog && (
        <button
          type="button"
          onClick={() => onReviewMcpLog(activePendingLog)}
          className="card-rose rounded-[16px] p-3.5 text-left flex items-center justify-between gap-2 shrink-0"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-volt shrink-0" />
              <span className="text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                Pending MCP Edit
              </span>
            </div>
            <p className="text-[11px] text-[#18181A]/80 dark:text-[#F2F2F4]/80 mt-0.5 truncate">
              {activePendingLog.agentName} · Review Diff
            </p>
          </div>
          <span className="rounded-full bg-white/80 dark:bg-[#1E2025] px-2.5 py-1 text-[11px] font-medium text-[#18181A] dark:text-[#F2F2F4] shrink-0">
            Review
          </span>
        </button>
      )}

      {/* TAB: BACKLINKS */}
      {inspectorTab === 'backlinks' && (
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-2">
            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Linked Mentions ({linkedMentions.length})
            </span>
            {linkedMentions.map((m) => (
              <button
                key={m.sourceNote.id}
                type="button"
                onClick={() => onSelectNote(m.sourceNote)}
                className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3 text-left flex flex-col gap-1 hover:bg-[#ECEAE7] dark:hover:bg-[#262930] transition-colors"
              >
                <span className="text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                  {m.sourceNote.title}
                </span>
                <p className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3] line-clamp-2 leading-relaxed">
                  {m.snippet}
                </p>
              </button>
            ))}
            {linkedMentions.length === 0 && (
              <p className="text-[12px] text-[#9A9AA1] px-1">No linked backlinks yet.</p>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Unlinked Mentions ({unlinkedMentions.length})
            </span>
            {unlinkedMentions.map((m) => (
              <div
                key={m.sourceNote.id}
                className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectNote(m.sourceNote)}
                    className="text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:underline truncate block"
                  >
                    {m.sourceNote.title}
                  </button>
                  <p className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] truncate">
                    {m.snippet}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onLinkUnlinkedMention(m.sourceNote.id, activeNote.title)}
                  className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16171B] px-2.5 py-1 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032] shrink-0"
                >
                  <Link2 className="w-3 h-3" strokeWidth={1.5} />
                  Link
                </button>
              </div>
            ))}
            {unlinkedMentions.length === 0 && (
              <p className="text-[12px] text-[#9A9AA1] px-1">All mentions are linked.</p>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Outgoing Links ({activeNote.links.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeNote.links.map((link) => (
                <button
                  key={link}
                  type="button"
                  onClick={() => onClickWikiLink(link)}
                  className="text-[11.5px] font-medium rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-1 text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
                >
                  [[{link}]]
                </button>
              ))}
              {activeNote.links.length === 0 && (
                <span className="text-[12px] text-[#9A9AA1]">No outgoing links yet.</span>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB: OUTLINE */}
      {inspectorTab === 'outline' && (
        <section className="flex flex-col gap-1">
          <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] mb-1">
            Document Outline ({outline.length})
          </span>
          {outline.map((h, i) => (
            <div
              key={`${h.slug}-${i}`}
              style={{ paddingLeft: `${(h.level - 1) * 12 + 10}px` }}
              className={`rounded-full pr-3 py-1.5 text-[13px] ${
                i === 0
                  ? 'bg-[#F6F5F3] dark:bg-[#1E2025] text-[#18181A] dark:text-[#F2F2F4] font-medium'
                  : 'text-[#6C6C72] dark:text-[#9B9CA3]'
              }`}
            >
              {h.text}
            </div>
          ))}
          {outline.length === 0 && (
            <p className="text-[12px] text-[#9A9AA1]">Add ## headings to build an outline.</p>
          )}
        </section>
      )}

      {/* TAB: LOCAL GRAPH */}
      {inspectorTab === 'graph' && (
        <section className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              Local Graph
            </span>
            <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
              Depth {graphDepth}
            </span>
          </div>

          <svg viewBox="0 0 220 148" className="w-full h-36" aria-label="Local knowledge graph">
            {localGraph.edges.map(([a, b], i) => {
              const pa = localGraph.positions.get(a);
              const pb = localGraph.positions.get(b);
              if (!pa || !pb) return null;
              return (
                <line
                  key={i}
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  stroke="#9A9AA1"
                  strokeWidth="1.2"
                  opacity="0.5"
                />
              );
            })}
            {localGraph.nodes.map((n) => {
              const pos = localGraph.positions.get(n.id);
              if (!pos) return null;
              const isCenter = n.id === activeNote.id;
              return (
                <g
                  key={n.id}
                  onClick={() => !isCenter && onSelectNote(n)}
                  className={isCenter ? '' : 'cursor-pointer'}
                >
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={isCenter ? 10 : 6.5}
                    fill={pos.color}
                    stroke={isCenter ? '#E2F51B' : 'transparent'}
                    strokeWidth={isCenter ? 3 : 0}
                  />
                  <title>{n.title}</title>
                </g>
              );
            })}
          </svg>

          <div className="flex items-center gap-2.5">
            <span className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">Depth</span>
            <input
              type="range"
              min={1}
              max={2}
              step={1}
              value={graphDepth}
              onChange={(e) => setGraphDepth(Number(e.target.value))}
              className="flex-1 accent-[#18181A] dark:accent-[#F2F2F4]"
            />
          </div>
        </section>
      )}

      {/* TAB: AGENT */}
      {inspectorTab === 'agent' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
              MCP Agent Activity
            </span>
            <button
              type="button"
              onClick={() => onSimulateMcpEdit(activeNote)}
              className="inline-flex items-center gap-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-1 text-[11px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
            >
              <Sparkles className="w-3 h-3 text-rose-magenta" strokeWidth={1.5} />
              Test Edit
            </button>
          </div>

          {mcpLogs.map((log) => (
            <div
              key={log.id}
              onClick={() => log.status === 'pending' && onReviewMcpLog(log)}
              className={`rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3 flex flex-col gap-1 ${
                log.status === 'pending'
                  ? 'ring-1 ring-rose-magenta/45 cursor-pointer hover:bg-rose-mist/25 dark:hover:bg-rose-deep/20'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      log.status === 'pending'
                        ? 'bg-volt ring-1 ring-black/20'
                        : log.status === 'applied'
                        ? 'bg-emerald-vitality'
                        : 'bg-[#9A9AA1]'
                    }`}
                  />
                  <span className="text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
                    {log.agentName}
                  </span>
                </div>
                <span className="text-[11px] text-[#6C6C72] dark:text-[#9B9CA3] shrink-0">
                  {formatRelativeTime(log.timestamp)}
                </span>
              </div>
              <p className="text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3] line-clamp-2">
                {log.reason}
              </p>
              <div className="flex items-center justify-between pt-0.5">
                <span className="font-mono text-[10.5px] text-[#9A9AA1] capitalize">
                  {log.status}
                </span>
                {log.status === 'pending' && (
                  <span className="text-[11px] font-medium text-rose-deep dark:text-rose-mid">
                    Review diff →
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Compact Agent Preview Footer */}
      {inspectorTab !== 'agent' && (
        <button
          type="button"
          onClick={() => onChangeTab('agent')}
          className="mt-auto rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3 flex items-center gap-2.5 text-left hover:bg-[#ECEAE7] dark:hover:bg-[#262930] shrink-0"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-rose-magenta shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
              {mcpLogs[0]?.agentName ?? 'Claude Code'} ready
            </span>
            <span className="text-[11px] text-[#6C6C72] dark:text-[#9B9CA3]">
              {mcpLogs.filter((l) => l.status === 'pending').length} Pending Edit
            </span>
          </div>
        </button>
      )}
    </aside>
  );
};
