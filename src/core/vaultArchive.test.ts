import assert from 'node:assert/strict';
import test from 'node:test';
import { extractTags, extractWikiLinks, parseFrontmatter } from './parser';
import {
  buildVaultZip,
  parseVaultZip,
  splitVaultNotePath,
  stripSingleCommonRoot,
} from './vaultArchive';

test('stripSingleCommonRoot removes shared wrapper directory only when all files share it', () => {
  assert.deepEqual(
    stripSingleCommonRoot([
      'lumina-vault-2026-12-24/Projects/Alpha/Launch Plan.md',
      'lumina-vault-2026-12-24/Daily/2026-12-24.md',
    ]),
    ['Projects/Alpha/Launch Plan.md', 'Daily/2026-12-24.md']
  );

  // Mixed roots stay intact
  assert.deepEqual(
    stripSingleCommonRoot(['Projects/A.md', 'Daily/B.md']),
    ['Projects/A.md', 'Daily/B.md']
  );

  // Loose files without directory stay intact
  assert.deepEqual(stripSingleCommonRoot(['Note A.md', 'Note B.md']), ['Note A.md', 'Note B.md']);
});

test('splitVaultNotePath preserves nested folders and strips markdown extension', () => {
  assert.deepEqual(splitVaultNotePath('Projects/Alpha/Launch Plan.md'), {
    folder: 'Projects/Alpha',
    title: 'Launch Plan',
  });
  assert.deepEqual(splitVaultNotePath('Root Note.md'), {
    folder: '',
    title: 'Root Note',
  });
});

test('buildVaultZip -> parseVaultZip round-trip preserves exact folder paths, YAML frontmatter, links, tags, and attachments', async () => {
  const launchMd = `---
status: In Progress
priority: P1
tags:
  - work/alpha
  - q4
---
# Launch Plan

Linked to [[Sync Architecture]] and #agents.
`;
  const dailyMd = `---
type: daily
date: 2026-12-24
---
- [ ] Review [[Launch Plan]]
`;

  const zip = buildVaultZip(
    [
      { path: 'Projects/Alpha/Launch Plan.md', content: launchMd },
      { path: 'Daily/2026-12-24.md', content: dailyMd },
    ],
    [
      {
        path: 'attachments/sample.png',
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
    ]
  );

  const bytes = await zip.generateAsync({ type: 'uint8array' });
  const parsed = await parseVaultZip(bytes);

  assert.equal(parsed.notes.length, 2);
  assert.equal(parsed.attachments.length, 1);

  const launch = parsed.notes.find((n) => n.title === 'Launch Plan');
  assert.ok(launch);
  assert.equal(launch.folder, 'Projects/Alpha');
  assert.equal(launch.content, launchMd);

  const fm = parseFrontmatter(launch.content);
  assert.equal(fm.frontmatter.status, 'In Progress');
  assert.equal(fm.frontmatter.priority, 'P1');
  assert.deepEqual(extractWikiLinks(launch.content), ['Sync Architecture']);
  assert.ok(extractTags(launch.content, fm.frontmatter).includes('work/alpha'));
  assert.ok(extractTags(launch.content, fm.frontmatter).includes('agents'));

  const daily = parsed.notes.find((n) => n.title === '2026-12-24');
  assert.ok(daily);
  assert.equal(daily.folder, 'Daily');
  assert.equal(daily.content, dailyMd);

  assert.equal(parsed.attachments[0].path, 'attachments/sample.png');
  assert.equal(parsed.attachments[0].mimeType, 'image/png');
});
