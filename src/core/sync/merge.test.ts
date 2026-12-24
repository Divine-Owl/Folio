import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeConflictCopyPath,
  normalizeVaultPath,
  resolveDuplicateRemoteFiles,
  resolveEditVsDelete,
  threeWayMerge,
} from './merge';

test('threeWayMerge cleanly auto-merges non-overlapping edits on both sides', () => {
  const base = '# Plan\n\nAlpha line\nMiddle line\nOmega line\n';
  const local = '# Plan\n\nAlpha line (local edit)\nMiddle line\nOmega line\n';
  const remote = '# Plan\n\nAlpha line\nMiddle line\nOmega line (remote edit)\n';

  const result = threeWayMerge(base, local, remote);
  assert.equal(result.status, 'clean');
  assert.equal(
    result.content,
    '# Plan\n\nAlpha line (local edit)\nMiddle line\nOmega line (remote edit)\n'
  );
});

test('threeWayMerge resolves identical concurrent edits cleanly', () => {
  const base = 'Line 1\nLine 2\n';
  const same = 'Line 1 updated\nLine 2\n';
  const result = threeWayMerge(base, same, same);
  assert.equal(result.status, 'clean');
  assert.equal(result.content, same);
});

test('threeWayMerge detects overlapping edits without injecting conflict markers', () => {
  const base = 'Line 1\nShared task\nLine 3\n';
  const local = 'Line 1\nShared task — local change\nLine 3\n';
  const remote = 'Line 1\nShared task — remote change\nLine 3\n';

  const result = threeWayMerge(base, local, remote);
  assert.equal(result.status, 'conflict');
  assert.equal(result.content, local);
  assert.equal(result.conflictCopyContent, remote);
  assert.equal(result.content.includes('<<<<<<<'), false);
  assert.equal(result.content.includes('>>>>>>>'), false);
});

test('threeWayMerge handles missing base safely as conflict without data loss', () => {
  const res = threeWayMerge(null, 'Local draft', 'Remote draft');
  assert.equal(res.status, 'conflict');
  assert.equal(res.content, 'Local draft');
  assert.equal(res.conflictCopyContent, 'Remote draft');
});

test('resolveDuplicateRemoteFiles keeps older remoteId canonical', () => {
  const { canonical, duplicates } = resolveDuplicateRemoteFiles([
    {
      id: 'id_newer',
      path: 'Projects/Alpha/Launch Plan.md',
      contentHash: 'aaa',
      deviceId: 'd2',
      createdTime: '2026-12-23T12:00:00Z',
    },
    {
      id: 'id_older',
      path: 'Projects/Alpha/Launch Plan.md',
      contentHash: 'bbb',
      deviceId: 'd1',
      createdTime: '2026-12-20T10:00:00Z',
    },
  ]);
  assert.equal(canonical.length, 1);
  assert.equal(canonical[0].id, 'id_older');
  assert.equal(duplicates.length, 1);
  assert.equal(duplicates[0].duplicate.id, 'id_newer');
});

test('resolveEditVsDelete preserves locally edited notes', () => {
  assert.equal(
    resolveEditVsDelete({ localModifiedSinceBase: true, localExists: true, remoteDeleted: true }),
    'preserve_local'
  );
  assert.equal(
    resolveEditVsDelete({ localModifiedSinceBase: false, localExists: true, remoteDeleted: true }),
    'delete_local'
  );
});

test('makeConflictCopyPath and normalizeVaultPath handle nested and unsafe paths', () => {
  assert.equal(
    makeConflictCopyPath('Projects/Alpha/Launch Plan.md', '2026-12-23'),
    'Projects/Alpha/Launch Plan (conflict 2026-12-23).md'
  );
  assert.equal(
    normalizeVaultPath('/../Projects/Alpha//Launch Plan.md'),
    'Projects/Alpha/Launch Plan.md'
  );
});
