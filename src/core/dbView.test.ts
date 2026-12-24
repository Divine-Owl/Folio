import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enrichNoteForDb,
  filterAndSortDbRows,
  formatFilterChipLabel,
} from './dbView';
import { NoteRecord } from './types';

function makeMockNote(overrides: Partial<NoteRecord> & Pick<NoteRecord, 'id' | 'path' | 'title'>): NoteRecord {
  return {
    content: 'Sample summary line for testing.\n- [x] Done task\n- [ ] Open task',
    contentHash: 'abc',
    frontmatter: {},
    tags: [],
    links: [],
    wordCount: 10,
    pinned: false,
    trashed: false,
    deletedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

const sampleNotes: NoteRecord[] = [
  makeMockNote({
    id: 'n1',
    path: 'Projects/Alpha/Launch Plan.md',
    title: 'Launch Plan',
    frontmatter: { status: 'In Progress', priority: 'P1', due: '2026-12-30' },
    tags: ['work/alpha', 'q4'],
    updatedAt: 3000,
  }),
  makeMockNote({
    id: 'n2',
    path: 'Projects/Alpha/Old Spec.md',
    title: 'Old Spec',
    frontmatter: { status: 'Archived', priority: 'Low', due: '2026-10-01' },
    tags: ['work/alpha'],
    updatedAt: 1000,
  }),
  makeMockNote({
    id: 'n3',
    path: 'Knowledge/Goals.md',
    title: 'Goals',
    frontmatter: { status: 'Done', priority: 'P2' },
    tags: ['knowledge'],
    updatedAt: 2000,
  }),
];

test('filterAndSortDbRows applies folder scope, AND filters, and search', () => {
  const rows = sampleNotes.map(enrichNoteForDb);
  const res = filterAndSortDbRows(rows, {
    source: 'folder:Projects',
    filters: [
      { id: 'f1', field: 'status', operator: '!=', value: 'Archived' },
    ],
    search: 'launch',
    sortKey: 'updatedAt',
    sortAsc: false,
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].note.title, 'Launch Plan');
  assert.equal(res[0].taskDone, 1);
  assert.equal(res[0].taskTotal, 2);
});

test('filterAndSortDbRows supports tag source scope and sorting by title', () => {
  const rows = sampleNotes.map(enrichNoteForDb);
  const res = filterAndSortDbRows(rows, {
    source: 'tag:#work',
    filters: [],
    search: '',
    sortKey: 'title',
    sortAsc: true,
  });
  assert.deepEqual(res.map((r) => r.note.title), ['Launch Plan', 'Old Spec']);
});

test('formatFilterChipLabel formats operators cleanly', () => {
  assert.equal(
    formatFilterChipLabel({ id: '1', field: 'status', operator: '!=', value: 'Archived' }),
    'Status != Archived'
  );
  assert.equal(
    formatFilterChipLabel({ id: '2', field: 'due', operator: 'not_empty', value: '' }),
    'Due is set'
  );
});
