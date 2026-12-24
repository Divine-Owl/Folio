import { extractTasksFromNote, getFolderFromPath } from './parser';
import {
  DatabaseFilterOperator,
  DatabaseFilterRule,
  DatabaseSortKey,
  NoteRecord,
  SavedDatabaseView,
} from './types';

export const SAVED_DB_VIEWS_META_KEY = 'savedDatabaseViews';

export const DEFAULT_DATABASE_VIEWS: SavedDatabaseView[] = [
  {
    id: 'view_projects',
    name: 'Projects Tracker',
    source: 'folder:Projects',
    layout: 'kanban',
    groupBy: 'status',
    sortKey: 'updatedAt',
    sortAsc: false,
    filters: [
      { id: 'flt_no_archived', field: 'status', operator: '!=', value: 'Archived' },
    ],
  },
  {
    id: 'view_all_notes',
    name: 'All Vault Notes',
    source: 'all',
    layout: 'table',
    groupBy: 'status',
    sortKey: 'updatedAt',
    sortAsc: false,
    filters: [],
  },
  {
    id: 'view_knowledge',
    name: 'Knowledge Index',
    source: 'folder:Knowledge',
    layout: 'cards',
    groupBy: 'status',
    sortKey: 'title',
    sortAsc: true,
    filters: [],
  },
];

export interface EnrichedDbRow {
  note: NoteRecord;
  status: string;
  priority: string;
  due: string;
  owner: string;
  taskTotal: number;
  taskDone: number;
  folder: string;
  excerpt: string;
}

export function normalizeStatus(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'Backlog';
  if (s === 'in progress' || s === 'active' || s === 'wip' || s === 'doing') return 'In Progress';
  if (s === 'review' || s === 'pending' || s === 'qa') return 'Review';
  if (s === 'done' || s === 'complete' || s === 'completed' || s === 'shipped') return 'Done';
  if (s === 'archived') return 'Archived';
  return String(raw).trim();
}

export function normalizePriority(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'p0' || s === 'urgent' || s === 'high') return 'High';
  if (s === 'p1') return 'P1';
  if (s === 'p2' || s === 'low') return 'Low';
  if (s === 'p3') return 'P3';
  return 'Medium';
}

export function priorityRank(priority: string): number {
  const p = priority.toLowerCase();
  if (p === 'high' || p === 'p0') return 4;
  if (p === 'p1') return 3;
  if (p === 'medium') return 2;
  return 1;
}

export function extractNoteExcerpt(content: string, maxLen = 120): string {
  const withoutFm = content.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  const withoutCode = withoutFm.replace(/```[\s\S]*?```/g, ' ');
  const line = withoutCode
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(
      (l) =>
        l.length > 0 &&
        !l.startsWith('#') &&
        !l.startsWith('|') &&
        !l.startsWith('$$') &&
        !l.startsWith('![[') &&
        !l.startsWith('>')
    );
  if (!line) return 'No summary yet.';
  const clean = line
    .replace(/^[-*]\s+\[[ xX]\]\s+/, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/[*_`]/g, '')
    .trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen).trimEnd()}…` : clean;
}

export function enrichNoteForDb(note: NoteRecord): EnrichedDbRow {
  const tasks = extractTasksFromNote(note);
  const doneCount = tasks.filter((t) => t.completed).length;
  const status = normalizeStatus(note.frontmatter.status);
  const priority = note.frontmatter.priority
    ? normalizePriority(note.frontmatter.priority)
    : 'Medium';
  const due =
    typeof note.frontmatter.due === 'string'
      ? note.frontmatter.due
      : typeof note.frontmatter.dueDate === 'string'
      ? note.frontmatter.dueDate
      : '';
  const owner = typeof note.frontmatter.owner === 'string' ? note.frontmatter.owner : '';
  return {
    note,
    status,
    priority,
    due,
    owner,
    taskTotal: tasks.length,
    taskDone: doneCount,
    folder: getFolderFromPath(note.path) || 'Root',
    excerpt: extractNoteExcerpt(note.content),
  };
}

export function matchesSourceScope(row: EnrichedDbRow, source: string): boolean {
  if (!source || source === 'all') return true;
  if (source.startsWith('folder:')) {
    const target = source.slice('folder:'.length).trim().toLowerCase();
    const noteFolder = row.folder.toLowerCase();
    return noteFolder === target || noteFolder.startsWith(`${target}/`);
  }
  if (source.startsWith('tag:')) {
    const target = source.slice('tag:'.length).replace(/^#/, '').trim().toLowerCase();
    return row.note.tags.some(
      (t) => t.toLowerCase() === target || t.toLowerCase().startsWith(`${target}/`)
    );
  }
  return true;
}

function readFieldValue(row: EnrichedDbRow, field: string): string {
  const f = field.toLowerCase();
  if (f === 'title') return row.note.title;
  if (f === 'status') return row.status;
  if (f === 'priority') return row.priority;
  if (f === 'due' || f === 'duedate') return row.due;
  if (f === 'owner') return row.owner;
  if (f === 'folder') return row.folder;
  if (f === 'tags') return row.note.tags.join(', ');
  const raw = row.note.frontmatter[field];
  if (Array.isArray(raw)) return raw.join(', ');
  return raw !== undefined ? String(raw) : '';
}

export function matchesFilterRule(row: EnrichedDbRow, rule: DatabaseFilterRule): boolean {
  const actual = readFieldValue(row, rule.field).trim();
  const expected = rule.value.trim();
  const aLow = actual.toLowerCase();
  const eLow = expected.toLowerCase();

  switch (rule.operator) {
    case '=':
      return aLow === eLow;
    case '!=':
      return aLow !== eLow;
    case 'contains':
      return aLow.includes(eLow);
    case 'not_empty':
      return actual.length > 0;
    case 'empty':
      return actual.length === 0;
    default:
      return true;
  }
}

export function formatFilterChipLabel(rule: DatabaseFilterRule): string {
  const fieldLabel =
    rule.field === 'due'
      ? 'Due'
      : rule.field.charAt(0).toUpperCase() + rule.field.slice(1);
  if (rule.operator === 'not_empty') return `${fieldLabel} is set`;
  if (rule.operator === 'empty') return `${fieldLabel} is empty`;
  const opLabel: Record<Exclude<DatabaseFilterOperator, 'not_empty' | 'empty'>, string> = {
    '=': '=',
    '!=': '!=',
    contains: 'contains',
  };
  return `${fieldLabel} ${opLabel[rule.operator]} ${rule.value}`;
}

export function filterAndSortDbRows(
  rows: EnrichedDbRow[],
  opts: {
    source: string;
    filters: DatabaseFilterRule[];
    search: string;
    sortKey: DatabaseSortKey;
    sortAsc: boolean;
  }
): EnrichedDbRow[] {
  const q = opts.search.trim().toLowerCase();
  const statusRank: Record<string, number> = {
    Backlog: 1,
    'In Progress': 2,
    Review: 3,
    Done: 4,
    Archived: 5,
  };

  const filtered = rows.filter((row) => {
    if (!matchesSourceScope(row, opts.source)) return false;
    for (const rule of opts.filters) {
      if (!matchesFilterRule(row, rule)) return false;
    }
    if (!q) return true;
    return (
      row.note.title.toLowerCase().includes(q) ||
      row.folder.toLowerCase().includes(q) ||
      row.status.toLowerCase().includes(q) ||
      row.owner.toLowerCase().includes(q) ||
      row.note.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  filtered.sort((a, b) => {
    let cmp = 0;
    switch (opts.sortKey) {
      case 'title':
        cmp = a.note.title.localeCompare(b.note.title);
        break;
      case 'status':
        cmp = (statusRank[a.status] ?? 99) - (statusRank[b.status] ?? 99);
        break;
      case 'priority':
        cmp = priorityRank(a.priority) - priorityRank(b.priority);
        break;
      case 'due':
        cmp = (a.due || '9999-99-99').localeCompare(b.due || '9999-99-99');
        break;
      case 'tasks':
        cmp = a.taskTotal - b.taskTotal;
        break;
      default:
        cmp = a.note.updatedAt - b.note.updatedAt;
    }
    return opts.sortAsc ? cmp : -cmp;
  });

  return filtered;
}
