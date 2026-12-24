import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VaultSearchEngine,
  parseSearchQuery,
  removeChipFromQuery,
} from './search';
import { NoteRecord } from './types';

function makeNote(partial: Partial<NoteRecord> & { id: string; title: string; path: string; content: string }): NoteRecord {
  return {
    contentHash: `hash_${partial.id}_${partial.content.length}`,
    frontmatter: {},
    tags: [],
    links: [],
    wordCount: partial.content.split(/\s+/).length,
    pinned: false,
    trashed: false,
    deletedAt: null,
    createdAt: 1000,
    updatedAt: 2000,
    ...partial,
  };
}

const sampleNotes: NoteRecord[] = [
  makeNote({
    id: 'n1',
    title: 'Launch Plan',
    path: 'Projects/Alpha/Launch Plan.md',
    frontmatter: { status: 'Active', priority: 'P1' },
    tags: ['work/alpha', 'q4'],
    content:
      '---\nstatus: Active\n---\n## Milestones\nOffline sync and calm bento surfaces.\n- [ ] Verify MCP bridge\n- [x] Ship tokens',
  }),
  makeNote({
    id: 'n2',
    title: 'Sync Architecture',
    path: 'Projects/Alpha/Sync Architecture.md',
    frontmatter: { status: 'Review', priority: 'P1' },
    tags: ['infra', 'sync'],
    content:
      '---\nstatus: Review\n---\nThree-way merge conflict resolution in IndexedDB.\n- [x] Write rollback snapshots',
  }),
  makeNote({
    id: 'n3',
    title: 'Reading Reflections',
    path: 'Private/Reading Reflections.md',
    frontmatter: { status: 'Done' },
    tags: ['personal', 'books'],
    content:
      'Notes on calm software design and offline voice tools.\n- [x] Finish chapter four',
  }),
];

test('parseSearchQuery extracts all operators and active chips', () => {
  const parsed = parseSearchQuery(
    'tag:#work path:"Projects/" file:"Launch" prop:status=Active task:open "calm bento" -voice sync'
  );
  assert.deepEqual(parsed.tags, ['work']);
  assert.deepEqual(parsed.paths, ['Projects/']);
  assert.deepEqual(parsed.files, ['Launch']);
  assert.deepEqual(parsed.props, [{ key: 'status', value: 'Active' }]);
  assert.equal(parsed.taskFilter, 'open');
  assert.deepEqual(parsed.exactPhrases, ['calm bento']);
  assert.deepEqual(parsed.excludes, ['voice']);
  assert.deepEqual(parsed.terms, ['sync']);
  assert.equal(parsed.chips.length, 7);
});

test('VaultSearchEngine supports MiniSearch full-text and operator filtering', () => {
  const engine = new VaultSearchEngine();
  engine.syncNotes(sampleNotes);

  // Nested tag operator (tag:#work matches work/alpha)
  const byTag = engine.search('tag:#work');
  assert.equal(byTag.items.length, 1);
  assert.equal(byTag.items[0].note.id, 'n1');

  // Path + prop operator
  const byProp = engine.search('path:"Projects/" prop:status=Review');
  assert.equal(byProp.items.length, 1);
  assert.equal(byProp.items[0].note.id, 'n2');

  // File operator
  const byFile = engine.search('file:"Launch"');
  assert.equal(byFile.items.length, 1);
  assert.equal(byFile.items[0].note.id, 'n1');

  // Task operators
  const openTasks = engine.search('task:open');
  assert.equal(openTasks.items.length, 1);
  assert.equal(openTasks.items[0].note.id, 'n1');

  const doneTasks = engine.search('task:done');
  assert.equal(doneTasks.items.length, 3);

  // Exact phrase + exclude
  const phraseAndExclude = engine.search('"calm" -voice');
  assert.equal(phraseAndExclude.items.length, 1);
  assert.equal(phraseAndExclude.items[0].note.id, 'n1');
});

test('VaultSearchEngine re-indexes automatically when notes change', () => {
  const engine = new VaultSearchEngine();
  engine.syncNotes(sampleNotes);

  assert.equal(engine.search('quantum').items.length, 0);

  const updated = sampleNotes.map((n) =>
    n.id === 'n3'
      ? { ...n, content: `${n.content}\nQuantum ledger idea`, contentHash: 'hash_updated' }
      : n
  );
  engine.syncNotes(updated);

  const hit = engine.search('quantum');
  assert.equal(hit.items.length, 1);
  assert.equal(hit.items[0].note.id, 'n3');
});

test('VaultSearchEngine supports regex and case-sensitive search', () => {
  const engine = new VaultSearchEngine();
  engine.syncNotes(sampleNotes);

  const regexHit = engine.search('Indexed[A-Z]{2}', { useRegex: true, matchCase: true });
  assert.equal(regexHit.regexError, null);
  assert.equal(regexHit.items.length, 1);
  assert.equal(regexHit.items[0].note.id, 'n2');

  const badRegex = engine.search('[unclosed', { useRegex: true });
  assert.ok(badRegex.regexError);
  assert.equal(badRegex.items.length, 0);
});

test('removeChipFromQuery cleanly removes operator tokens', () => {
  const next = removeChipFromQuery('tag:#work path:"Projects/" sync', 'path:"Projects/"');
  assert.equal(next, 'tag:#work sync');
});
