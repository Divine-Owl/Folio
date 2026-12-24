import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  formatShortDate,
  getFolderFromPath,
  getTodayIso,
  shiftIsoDate,
} from '../core/parser';
import { NoteRecord, ParsedTask } from '../core/types';

type TaskBucket = 'today' | 'upcoming' | 'overdue' | 'nodate' | 'all' | 'completed';
type GroupMode = 'due' | 'note';

interface TasksViewProps {
  notes: NoteRecord[];
  tasks: ParsedTask[];
  onToggleTask: (task: ParsedTask) => void;
  onAddTask: (noteId: string, text: string, dueDate: string | null) => void;
  onSelectNoteById: (noteId: string) => void;
}

interface TaskSection {
  id: string;
  label: string;
  dotColor: string;
  items: ParsedTask[];
  noteId?: string;
}

export const TasksView: React.FC<TasksViewProps> = ({
  notes,
  tasks,
  onToggleTask,
  onAddTask,
  onSelectNoteById,
}) => {
  const todayIso = getTodayIso();
  const weekAheadIso = shiftIsoDate(todayIso, 7);

  const [bucket, setBucket] = useState<TaskBucket>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('due');
  const [tagFilter, setTagFilter] = useState<string>('All');
  const [folderFilter, setFolderFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskDue, setNewTaskDue] = useState(todayIso);
  const [targetNoteId, setTargetNoteId] = useState<string>('');

  const defaultTargetId = useMemo(() => {
    const daily = notes.find((n) => n.path === `Daily/${todayIso}.md`);
    return daily?.id ?? notes[0]?.id ?? '';
  }, [notes, todayIso]);

  const effectiveTargetId = targetNoteId || defaultTargetId;

  const allTags = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => t.tags.forEach((tag) => set.add(tag)));
    return Array.from(set).sort();
  }, [tasks]);

  const allFolders = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => set.add(getFolderFromPath(t.notePath) || 'Root'));
    return Array.from(set).sort();
  }, [tasks]);

  const counters = useMemo(() => {
    const open = tasks.filter((t) => !t.completed);
    const dueToday = open.filter((t) => t.dueDate === todayIso).length;
    const overdue = open.filter((t) => Boolean(t.dueDate && t.dueDate < todayIso)).length;
    return {
      open: open.length,
      dueToday,
      overdue,
      completed: tasks.length - open.length,
    };
  }, [tasks, todayIso]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (tagFilter !== 'All' && !t.tags.includes(tagFilter)) return false;
      if (folderFilter !== 'All' && (getFolderFromPath(t.notePath) || 'Root') !== folderFilter) {
        return false;
      }
      if (
        q &&
        !t.text.toLowerCase().includes(q) &&
        !t.noteTitle.toLowerCase().includes(q) &&
        !t.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return false;
      }
      if (bucket === 'completed') return t.completed;
      if (bucket === 'today') return !t.completed && t.dueDate === todayIso;
      if (bucket === 'overdue') return !t.completed && Boolean(t.dueDate && t.dueDate < todayIso);
      if (bucket === 'upcoming') return !t.completed && Boolean(t.dueDate && t.dueDate > todayIso);
      if (bucket === 'nodate') return !t.completed && !t.dueDate;
      return !t.completed;
    });
  }, [tasks, bucket, tagFilter, folderFilter, search, todayIso]);

  const sections = useMemo<TaskSection[]>(() => {
    if (groupMode === 'note') {
      const map = new Map<string, TaskSection>();
      for (const t of filteredTasks) {
        const existing = map.get(t.noteId);
        if (existing) {
          existing.items.push(t);
        } else {
          map.set(t.noteId, {
            id: `note:${t.noteId}`,
            label: t.noteTitle,
            dotColor: '#2FB858',
            items: [t],
            noteId: t.noteId,
          });
        }
      }
      return Array.from(map.values());
    }

    // Group by Due Date
    if (bucket === 'completed') {
      return filteredTasks.length > 0
        ? [{ id: 'done', label: 'Completed', dotColor: '#2FB858', items: filteredTasks }]
        : [];
    }

    const overdue: ParsedTask[] = [];
    const today: ParsedTask[] = [];
    const thisWeek: ParsedTask[] = [];
    const later: ParsedTask[] = [];
    const noDate: ParsedTask[] = [];

    for (const t of filteredTasks) {
      if (!t.dueDate) noDate.push(t);
      else if (t.dueDate < todayIso) overdue.push(t);
      else if (t.dueDate === todayIso) today.push(t);
      else if (t.dueDate <= weekAheadIso) thisWeek.push(t);
      else later.push(t);
    }

    const byDateAsc = (a: ParsedTask, b: ParsedTask) =>
      (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
    overdue.sort(byDateAsc);
    thisWeek.sort(byDateAsc);
    later.sort(byDateAsc);

    const out: TaskSection[] = [];
    if (overdue.length > 0) {
      out.push({ id: 'overdue', label: 'Overdue', dotColor: '#FF7614', items: overdue });
    }
    if (today.length > 0) {
      out.push({ id: 'today', label: 'Today', dotColor: '#2FB858', items: today });
    }
    if (thisWeek.length > 0) {
      out.push({ id: 'week', label: 'This Week', dotColor: '#6C6C72', items: thisWeek });
    }
    if (later.length > 0) {
      out.push({ id: 'later', label: 'Later', dotColor: '#9A9AA1', items: later });
    }
    if (noDate.length > 0) {
      out.push({ id: 'nodate', label: 'No Date', dotColor: '#9A9AA1', items: noDate });
    }
    return out;
  }, [filteredTasks, groupMode, bucket, todayIso, weekAheadIso]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text || !effectiveTargetId) return;
    onAddTask(effectiveTargetId, text, newTaskDue || null);
    setNewTaskText('');
  };

  const tabs: Array<{ id: TaskBucket; label: string }> = [
    { id: 'today', label: 'Today' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'nodate', label: 'No Date' },
    { id: 'all', label: 'All' },
    { id: 'completed', label: 'Completed' },
  ];

  const targetNoteLabel = (id: string) => {
    const n = notes.find((note) => note.id === id);
    if (!n) return 'Select note';
    if (n.path === `Daily/${todayIso}.md`) return "Today's Note";
    return n.title;
  };

  return (
    <div className="flex-1 min-w-0 h-full bg-white dark:bg-[#16171B] rounded-[26px] pane-shadow border border-white/80 dark:border-white/[0.06] overflow-y-auto px-6 sm:px-8 py-6 pane-enter">
      <div className="max-w-[920px] mx-auto flex flex-col gap-5 pb-6">
        {/* Header with Doto KPI Counters */}
        <header className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="font-display font-normal text-[36px] tracking-[-0.9px] text-[#18181A] dark:text-[#F2F2F4]">
            Tasks
          </h1>

          <div className="flex flex-wrap items-center gap-6">
            <div className="inline-flex items-baseline gap-2">
              <span className="font-kpi font-bold tabular-nums text-[28px] leading-none text-[#18181A] dark:text-[#F2F2F4]">
                {counters.open}
              </span>
              <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">Open</span>
            </div>
            <div className="inline-flex items-baseline gap-2">
              <span className="font-kpi font-bold tabular-nums text-[28px] leading-none text-[#18181A] dark:text-[#F2F2F4]">
                {counters.dueToday}
              </span>
              <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">Due today</span>
            </div>
            <div className="inline-flex items-baseline gap-2">
              <span className="font-kpi font-bold tabular-nums text-[28px] leading-none text-[#9D4400] dark:text-[#FFB690]">
                {counters.overdue}
              </span>
              <span className="text-[12.5px] text-[#6C6C72] dark:text-[#9B9CA3]">Overdue</span>
            </div>
          </div>
        </header>

        {/* Quick Add Task Pill Bar */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-5 pr-2 py-2"
        >
          <input
            type="text"
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            placeholder="Add a task..."
            aria-label="New task text"
            className="flex-1 min-w-[160px] bg-transparent text-[14px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
          />

          <label className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16171B] px-3 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-[0_2px_6px_rgba(18,18,20,0.03)] cursor-pointer shrink-0">
            <Calendar className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
            <input
              type="date"
              value={newTaskDue}
              onChange={(e) => setNewTaskDue(e.target.value)}
              aria-label="Task due date"
              className="bg-transparent outline-none cursor-pointer w-[108px] text-[12px]"
            />
          </label>

          <div className="relative inline-flex items-center shrink-0">
            <select
              value={effectiveTargetId}
              onChange={(e) => setTargetNoteId(e.target.value)}
              aria-label="Target note"
              className="appearance-none rounded-full bg-white dark:bg-[#16171B] pl-3.5 pr-7 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-[0_2px_6px_rgba(18,18,20,0.03)] outline-none cursor-pointer max-w-[160px] truncate"
            >
              {notes.map((n) => (
                <option key={n.id} value={n.id}>
                  {targetNoteLabel(n.id)}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#6C6C72] pointer-events-none absolute right-2.5"
              strokeWidth={1.75}
            />
          </div>

          <button
            type="submit"
            aria-label="Add task"
            className="w-9 h-9 rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] inline-flex items-center justify-center hover:opacity-90 transition-opacity shrink-0"
          >
            <Plus className="w-4 h-4" strokeWidth={2} />
          </button>
        </form>

        {/* Segmented Filters & Group By Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Task filter buckets"
            className="flex flex-wrap items-center gap-0.5 p-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025]"
          >
            {tabs.map((tab) => {
              const active = bucket === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setBucket(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-all ${
                    active
                      ? 'bg-white dark:bg-[#303032] text-[#18181A] dark:text-[#F2F2F4] shadow-sm'
                      : 'text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Search */}
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[#9A9AA1] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                aria-label="Search tasks"
                className="w-[126px] rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-8 pr-6 py-1.5 text-[12px] text-[#18181A] dark:text-[#F2F2F4] placeholder:text-[#9A9AA1] outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear task search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9A9AA1] hover:text-[#18181A]"
                >
                  <X className="w-3 h-3" strokeWidth={1.75} />
                </button>
              )}
            </div>

            <div className="relative inline-flex items-center">
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                aria-label="Filter by tag"
                className="appearance-none rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-3 pr-6 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] outline-none cursor-pointer"
              >
                <option value="All">Tag</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3 h-3 text-[#6C6C72] pointer-events-none absolute right-2"
                strokeWidth={1.75}
              />
            </div>

            <div className="relative inline-flex items-center">
              <select
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                aria-label="Filter by folder"
                className="appearance-none rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] pl-3 pr-6 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] outline-none cursor-pointer"
              >
                <option value="All">Folder</option>
                {allFolders.map((folder) => (
                  <option key={folder} value={folder}>
                    {folder}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3 h-3 text-[#6C6C72] pointer-events-none absolute right-2"
                strokeWidth={1.75}
              />
            </div>

            <button
              type="button"
              onClick={() => setGroupMode((m) => (m === 'due' ? 'note' : 'due'))}
              className="inline-flex items-center gap-1 rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-3.5 py-1.5 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors"
            >
              Group By: {groupMode === 'due' ? 'Due Date' : 'Source Note'}
            </button>
          </div>
        </div>

        {/* Grouped Task Sections */}
        {sections.length === 0 ? (
          <div className="rounded-[22px] bg-[#F6F5F3] dark:bg-[#1E2025] py-16 text-center text-[13.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
            No tasks match this view. Add one above or write <code className="font-mono">- [ ]</code> in any note.
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {sections.map((section) => (
              <section key={section.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: section.dotColor }}
                    />
                    {section.noteId ? (
                      <button
                        type="button"
                        onClick={() => onSelectNoteById(section.noteId!)}
                        className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4] hover:text-[#006E2C] dark:hover:text-[#5DDF7A]"
                      >
                        {section.label}
                      </button>
                    ) : (
                      <h2 className="text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]">
                        {section.label}
                      </h2>
                    )}
                  </div>
                  <span className="text-[11.5px] text-[#9A9AA1] dark:text-[#65666D] tabular-nums">
                    {section.items.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {section.items.map((task) => {
                    const isOverdue =
                      !task.completed && Boolean(task.dueDate && task.dueDate < todayIso);
                    const isToday = task.dueDate === todayIso;
                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-3 rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] px-4 py-3 transition-colors hover:bg-[#ECEAE7] dark:hover:bg-[#262930]"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onToggleTask(task)}
                            aria-label={`${task.completed ? 'Mark incomplete' : 'Mark complete'}: ${task.text}`}
                            className={`w-[18px] h-[18px] rounded-full border inline-flex items-center justify-center shrink-0 transition-colors ${
                              task.completed
                                ? 'bg-[#18181A] border-[#18181A] text-white dark:bg-[#F2F2F4] dark:border-[#F2F2F4] dark:text-[#0D0E11]'
                                : 'bg-white dark:bg-[#16171B] border-[#9A9AA1] dark:border-[#65666D] hover:border-[#2FB858]'
                            }`}
                          >
                            {task.completed && <Check className="w-2.5 h-2.5" strokeWidth={2.75} />}
                          </button>

                          <span
                            className={`text-[14px] truncate ${
                              task.completed
                                ? 'line-through text-[#9A9AA1] dark:text-[#65666D]'
                                : 'text-[#18181A] dark:text-[#F2F2F4]'
                            }`}
                          >
                            {task.text}
                          </span>

                          {task.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[11px] bg-white dark:bg-[#16171B] text-[#6C6C72] dark:text-[#9B9CA3] shrink-0"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {task.dueDate && (
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-medium ${
                                isOverdue
                                  ? 'bg-[#FFAC52]/35 text-[#783200] dark:bg-[#783200]/55 dark:text-[#FFB690]'
                                  : isToday
                                  ? 'bg-[#D8E2D8] text-[#005320] dark:bg-[#003914] dark:text-[#C6FFC7]'
                                  : 'bg-white dark:bg-[#16171B] text-[#6C6C72] dark:text-[#9B9CA3]'
                              }`}
                            >
                              {isToday ? 'Today' : formatShortDate(task.dueDate)}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectNoteById(task.noteId)}
                            className="px-3 py-1 rounded-full text-[11.5px] font-medium bg-white dark:bg-[#16171B] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors shadow-[0_1px_4px_rgba(18,18,20,0.03)]"
                          >
                            [[{task.noteTitle}]]
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
