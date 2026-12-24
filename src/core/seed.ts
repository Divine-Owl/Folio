import { db } from './db';
import {
  computeContentHash,
  countWords,
  extractTags,
  extractWikiLinks,
  getTodayIso,
  parseFrontmatter,
  shiftIsoDate,
} from './parser';
import { McpLogRecord, NoteRecord, SnapshotRecord, SyncStateRecord } from './types';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

async function makeNote(
  id: string,
  path: string,
  title: string,
  content: string,
  opts: { pinned?: boolean; trashed?: boolean; deletedAt?: number | null; createdAt: number; updatedAt: number }
): Promise<NoteRecord> {
  const { frontmatter } = parseFrontmatter(content);
  const contentHash = await computeContentHash(content);
  return {
    id,
    path,
    title,
    content,
    contentHash,
    frontmatter,
    tags: extractTags(content, frontmatter),
    links: extractWikiLinks(content),
    wordCount: countWords(content),
    pinned: opts.pinned ?? false,
    trashed: opts.trashed ?? false,
    deletedAt: opts.deletedAt ?? null,
    createdAt: opts.createdAt,
    updatedAt: opts.updatedAt,
  };
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingCount = await db.notes.count();
  if (existingCount > 0) return;

  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;
  const day = 24 * hr;

  const todayIso = getTodayIso();
  const yesterdayIso = shiftIsoDate(todayIso, -1);
  const twoDaysAgoIso = shiftIsoDate(todayIso, -2);
  const tomorrowIso = shiftIsoDate(todayIso, 3);
  const nextWeekIso = shiftIsoDate(todayIso, 7);

  const launchPlanContent = `---
status: "In Progress"
priority: P1
due: ${nextWeekIso}
owner: Alex
tags: [work/alpha, q4]
---
## Release Milestones

Our desktop release focuses on calm offline-first editing backed by [[Sync Architecture]] and the tactile bento surfaces defined in [[Stitch UI Spec]].

- [x] Finalize Google Drive appDataFolder schema
- [ ] Verify local MCP bridge conflict resolution @due(${yesterdayIso}) #work/alpha
- [ ] Run Windows 1440×900 contrast audit @due(${tomorrowIso}) #design
- [ ] Approve Claude Code MCP pull diff @due(${todayIso}) #agents
- [x] Ship Luminous Calm Bento token sheet

> [!tip]+ Local MCP Indexing
> Local MCP agents automatically index any note tagged #work/alpha into your daily review summary and draft proposals inside [[MCP Live Bridge]].

> [!warning]- Pre-Release Guardrail
> Never skip the pre-MCP snapshot before applying automated edits. Target sync latency stays under $t_{\\text{sync}} \\le 120\\text{ ms}$.

\`\`\`yaml
mcp_bridge:
  mode: "local-socket"
  sync_interval_ms: 1200
  snapshot_on_apply: true
\`\`\`

\`\`\`mermaid
flowchart LR
  Editor[Live Preview] --> Dexie[(IndexedDB)]
  Dexie --> Search[MiniSearch Index]
  Dexie --> MCP[Local MCP Bridge]
\`\`\`

| Workstream | Lead | Status |
| --- | --- | --- |
| Live Preview | Alex | On track |
| Drive Sync | Maya | In review |
| MCP Bridge | Devon | Active |

![[Sync Architecture]]

See also [[Q4 Knowledge Goals]] for quarterly milestones and [[Meeting Notes - Dec 21]] for engineering alignment.`;

  const launchPlanProposed = launchPlanContent
    .replace(
      `- [ ] Verify local MCP bridge conflict resolution @due(${yesterdayIso}) #work/alpha`,
      `- [ ] Verify local MCP bridge conflict resolution @due(${yesterdayIso}) #work/alpha
- [ ] Finalize MCP Bridge checklist @due(${tomorrowIso}) #launch
- [ ] Publish Windows installer checksums @due(${nextWeekIso}) #release`
    )
    .replace('> [!tip]+ Local MCP Indexing', '> [!tip]+ Local MCP Indexing & Proposals');

  const syncArchContent = `---
status: Review
priority: P1
due: ${tomorrowIso}
owner: Maya
tags: [infra, sync]
---
## Conflict Resolution

Every local edit commits immediately to IndexedDB, then batches via a CRDT-lite three-way merge to handle any sync conflict without overwriting local drafts. Both versions remain inspectable in a calm side-by-side diff sheet.

- [x] Design SHA-256 content hash index
- [x] Implement Dexie local-first tables
- [ ] Review Sync Architecture conflict notes @due(${todayIso}) #infra
- [x] Write rollback snapshot generator
- [x] Document appDataFolder manifest layout

> [!info] Three-Way Merge Invariant
> Content hashes are verified with SHA-256 so divergence is detected deterministically in $O(n)$ time.

$$
H(\\text{doc}) = \\text{SHA256}(\\text{frontmatter} \\parallel \\text{body})
$$

\`\`\`json
{
  "strategy": "crdt-three-way",
  "conflict_policy": "preserve-both",
  "storage": "indexeddb-dexie"
}
\`\`\`

Background workers verify SHA-256 checksums against Google Drive \`appDataFolder\` every 60 seconds when connected, keeping battery and CPU impact near zero. Connected directly with [[Launch Plan]] and [[MCP Live Bridge]].`;

  const stitchSpecContent = `---
status: Done
priority: P2
due: ${twoDaysAgoIso}
owner: Alex
tags: [design, system]
---
## Luminous Calm Bento System

Replace harsh 1px grid borders with warm alabaster canvas (#EFEEEC), floating white panes (26px radius), and subtle tonal elevation.

- [x] Define Light & Dark surface tokens
- [x] Pair Inter with Doto dot-matrix KPI numerals
- [x] Tune Emerald, Solar Amber, and Rose-Magenta gradients
- [x] Audit WCAG contrast on dark bento cards
- [x] Build pill-shaped tab bar and frosted modals
- [x] Verify JetBrains Mono code block rhythm

Referenced by [[Launch Plan]] and [[Daily Note Template]]. Unlinked mention test: we drafted launch plan refinements earlier this week.`;

  const mcpBridgeContent = `---
status: "In Progress"
priority: P1
due: ${tomorrowIso}
owner: Devon
tags: [agents, mcp]
---
## Local Socket Protocol

The Local MCP Bridge exposes read and proposal-only write tools to Claude Code and Cursor over localhost. Every proposed edit is logged and awaits explicit human approval before touching IndexedDB.

- [x] Scaffold mcpLogs table in Dexie
- [x] Implement pre-MCP automatic snapshot
- [ ] Add unified diff toggle to review modal @due(${todayIso}) #agents
- [x] Highlight active agents with Rose-Magenta pulse
- [x] Wire volt selection indicator

Integrates with [[Sync Architecture]] and [[Launch Plan]] to protect local-first integrity.`;

  const voiceMemoContent = `---
status: Backlog
priority: P2
due: ${shiftIsoDate(todayIso, 14)}
owner: Alex
tags: [mcp, ideas]
---
## Offline Voice Memo Parser

Explore running a lightweight local transcript pass that converts voice memos into structured Markdown notes with frontmatter and action items.

- [ ] Benchmark browser Web Audio capture
- [x] Sketch note template output format
- [ ] Connect draft output to [[Launch Plan]]
- [ ] Evaluate automatic #tag suggestions`;

  const dailyTodayContent = `---
type: daily
date: ${todayIso}
tags: [daily, journal]
---
## Top 3 Priorities

- [x] Ship [[Launch Plan]] architecture review
- [ ] Audit [[Sync Architecture]] conflict edge cases @due(${todayIso})
- [ ] Review Claude Code MCP pull diff @due(${todayIso}) #agents

## Tasks

- [ ] Send updated tokens to design team @due(${tomorrowIso}) #design

## Notes & Log

Morning pairing on [[Stitch UI Spec]] felt effortless once we replaced 1px borders with soft alabaster tonal elevation. Checked the queue in [[MCP Live Bridge]] and drafted launch plan notes for the holiday freeze.

## Evening Reflection

What gave me energy today? Quiet uninterrupted writing blocks before noon.`;

  const dailyYesterdayContent = `---
type: daily
date: ${yesterdayIso}
tags: [daily, journal]
---
## Notes & Log

Aligned engineering timelines with [[Meeting Notes - Dec 21]] and reviewed [[Q4 Knowledge Goals]]. Drafted launch plan milestones and double-checked IndexedDB snapshot recovery.

- [x] Back up sample vault JSON
- [x] Test [[Sync Architecture]] checksum computation`;

  const knowledgeGoalsContent = `---
status: "In Progress"
priority: P1
tags: [knowledge, q4]
---
## Q4 Knowledge Goals

Build a calm, durable second brain that stays fast offline and readable ten years from now. Primary deliverable tracked inside [[Launch Plan]].

- [x] Standardize YAML frontmatter fields across folders
- [x] Interconnect core architecture notes in the graph
- [ ] Prune stale drafts and archive old brainstorms @due(${nextWeekIso}) #knowledge

Connected notes: [[Sync Architecture]], [[Stitch UI Spec]], and [[MCP Live Bridge]].`;

  const meetingNotesContent = `---
status: Done
date: ${twoDaysAgoIso}
tags: [meetings, work/alpha]
---
## Engineering Alignment

Aligned engineering dates with [[Launch Plan]] before holiday freeze. Agreed to keep all note storage strictly local-first in IndexedDB with zero cloud lock-in.

| Topic | Decision | Follow-up |
| --- | --- | --- |
| Sync engine | Three-way merge with snapshots | [[Sync Architecture]] |
| Agent safety | Human approval diff modal | [[MCP Live Bridge]] |
| UI tokens | Luminous Calm Bento | [[Stitch UI Spec]] |

- [x] Share meeting summary with Maya and Devon`;

  const privateNoteContent = `---
tags: [personal, private]
---
## Reading Reflections

Notes from quiet evening reading on calm software and enduring tools for thought.

- Local-first software treats user files as sovereign artifacts.
- Fast keyboard navigation (Ctrl+O and Ctrl+P) builds creative momentum.
- Small visual cues like the dot-matrix counters make progress feel tangible without noise.`;

  const templateContent = `---
type: daily
tags: [daily, template]
---
## Top 3 Priorities ({{weekday}}, {{date}})

- [ ] 
- [ ] 
- [ ] 

## Notes & Log

Linked: [[{{yesterday}}]] · Next: [[{{tomorrow}}]]
Captured at {{time}}.

## Evening Reflection

What gave me energy today?`;

  const projectTemplateContent = `---
status: Backlog
priority: Medium
tags: [project, template]
---
## {{title}}

Created on {{date}} ({{weekday}}) at {{time}}.

## Goals

- [ ] Define scope & milestones
- [ ] Link related notes from [[Q4 Knowledge Goals]]

## Notes

`;

  const trashedOneContent = `---
tags: [work/alpha]
---
## Q4 Brainstorm

Early rough outline of ideas replaced by [[Launch Plan]].`;

  const trashedTwoContent = `---
tags: [meetings]
---
## Old Meeting Notes

Archived quick notes from an earlier planning sync.`;

  const notes: NoteRecord[] = await Promise.all([
    makeNote('note_launch', 'Projects/Alpha/Launch Plan.md', 'Launch Plan', launchPlanContent, {
      pinned: true,
      createdAt: now - 14 * day,
      updatedAt: now - 2 * min,
    }),
    makeNote('note_sync', 'Projects/Alpha/Sync Architecture.md', 'Sync Architecture', syncArchContent, {
      createdAt: now - 12 * day,
      updatedAt: now - 1 * hr,
    }),
    makeNote('note_stitch', 'Projects/Alpha/Stitch UI Spec.md', 'Stitch UI Spec', stitchSpecContent, {
      createdAt: now - 10 * day,
      updatedAt: now - 2 * day,
    }),
    makeNote('note_mcp', 'Projects/Alpha/MCP Live Bridge.md', 'MCP Live Bridge', mcpBridgeContent, {
      createdAt: now - 9 * day,
      updatedAt: now - 12 * min,
    }),
    makeNote(
      'note_voice',
      'Projects/Alpha/Offline Voice Memo Parser.md',
      'Offline Voice Memo Parser',
      voiceMemoContent,
      {
        createdAt: now - 6 * day,
        updatedAt: now - 4 * day,
      }
    ),
    makeNote('note_daily_today', `Daily/${todayIso}.md`, todayIso, dailyTodayContent, {
      createdAt: now - 6 * hr,
      updatedAt: now - 18 * min,
    }),
    makeNote('note_daily_yest', `Daily/${yesterdayIso}.md`, yesterdayIso, dailyYesterdayContent, {
      createdAt: now - 1 * day - 4 * hr,
      updatedAt: now - 1 * day,
    }),
    makeNote('note_goals', 'Knowledge/Q4 Knowledge Goals.md', 'Q4 Knowledge Goals', knowledgeGoalsContent, {
      pinned: true,
      createdAt: now - 20 * day,
      updatedAt: now - 3 * hr,
    }),
    makeNote(
      'note_meeting',
      'Meetings/Meeting Notes - Dec 21.md',
      'Meeting Notes - Dec 21',
      meetingNotesContent,
      {
        createdAt: now - 2 * day,
        updatedAt: now - 2 * day,
      }
    ),
    makeNote('note_private', 'Private/Reading Reflections.md', 'Reading Reflections', privateNoteContent, {
      createdAt: now - 15 * day,
      updatedAt: now - 5 * day,
    }),
    makeNote('note_template', 'Templates/Daily Note Template.md', 'Daily Note Template', templateContent, {
      createdAt: now - 25 * day,
      updatedAt: now - 10 * day,
    }),
    makeNote('note_template_project', 'Templates/Project Brief Template.md', 'Project Brief Template', projectTemplateContent, {
      createdAt: now - 20 * day,
      updatedAt: now - 8 * day,
    }),
    // Soft-deleted sample notes for D12 Trash & Recovery
    makeNote('note_trash_1', 'Projects/Q4 Brainstorm.md', 'Q4 Brainstorm', trashedOneContent, {
      trashed: true,
      deletedAt: now - 2 * day,
      createdAt: now - 18 * day,
      updatedAt: now - 2 * day,
    }),
    makeNote('note_trash_2', 'Inbox/Old Meeting Notes.md', 'Old Meeting Notes', trashedTwoContent, {
      trashed: true,
      deletedAt: now - 5 * day,
      createdAt: now - 22 * day,
      updatedAt: now - 5 * day,
    }),
  ]);

  await db.notes.bulkPut(notes);

  const syncRows: SyncStateRecord[] = notes.map((n) => ({
    path: n.path,
    remoteId: `gdrive_${n.id}`,
    remoteRev: 'v14',
    lastSyncedHash: n.contentHash,
    baseContent: n.content,
    status: n.id === 'note_sync' ? 'conflict' : n.id === 'note_launch' ? 'pending_push' : 'synced',
  }));
  await db.syncState.bulkPut(syncRows);

  const snapshots: SnapshotRecord[] = [
    {
      id: uid('snap'),
      noteId: 'note_launch',
      notePath: 'Projects/Alpha/Launch Plan.md',
      content: launchPlanContent.replace(
        '- [x] Finalize Google Drive appDataFolder schema',
        '- [ ] Finalize Google Drive appDataFolder schema'
      ),
      reason: 'pre-mcp',
      label: 'Claude Desktop · Pre-MCP Snapshot',
      createdAt: now - 2 * hr,
    },
    {
      id: uid('snap'),
      noteId: 'note_launch',
      notePath: 'Projects/Alpha/Launch Plan.md',
      content: launchPlanContent.replace(
        'status: "In Progress"',
        'status: Review'
      ),
      reason: 'auto',
      label: 'Local Desktop · Auto Save',
      createdAt: now - 1 * day,
    },
    {
      id: uid('snap'),
      noteId: 'note_launch',
      notePath: 'Projects/Alpha/Launch Plan.md',
      content: launchPlanContent.split('\n').slice(0, 16).join('\n'),
      reason: 'auto',
      label: 'Initial Draft',
      createdAt: now - 4 * day,
    },
    {
      id: uid('snap'),
      noteId: 'note_sync',
      notePath: 'Projects/Alpha/Sync Architecture.md',
      content: syncArchContent.replace('every 60 seconds', 'every 15 seconds'),
      reason: 'conflict',
      label: 'Conflict Copy · Mobile Sync',
      createdAt: now - 35 * min,
    },
  ];
  await db.snapshots.bulkPut(snapshots);

  const mcpLogs: McpLogRecord[] = [
    {
      id: 'mcp_pending_1',
      timestamp: now - 2 * min,
      agentName: 'Claude Desktop',
      tool: 'propose_note_edit',
      targetPath: 'Projects/Alpha/Launch Plan.md',
      status: 'pending',
      reason: 'Added MCP Bridge checklist item and Windows installer checksum milestone.',
      originalContent: launchPlanContent,
      proposedContent: launchPlanProposed,
    },
    {
      id: 'mcp_applied_1',
      timestamp: now - 42 * min,
      agentName: 'Cursor',
      tool: 'read_note',
      targetPath: 'Projects/Alpha/Sync Architecture.md',
      status: 'applied',
      reason: 'Indexed three-way merge specification for local workspace context.',
      originalContent: syncArchContent,
      proposedContent: syncArchContent,
    },
    {
      id: 'mcp_rejected_1',
      timestamp: now - 5 * hr,
      agentName: 'Claude Code',
      tool: 'propose_note_edit',
      targetPath: 'Projects/Alpha/Stitch UI Spec.md',
      status: 'rejected',
      reason: 'Suggested increasing card border width to 1px solid (declined to preserve tonal depth).',
      originalContent: stitchSpecContent,
      proposedContent: stitchSpecContent,
    },
  ];
  await db.mcpLogs.bulkPut(mcpLogs);

  await db.meta.bulkPut([
    { key: 'theme', value: 'light' },
    { key: 'deviceId', value: 'win-desktop-01' },
    { key: 'vaultName', value: 'Personal Vault' },
    { key: 'storageMode', value: 'local' },
    { key: 'autoSync', value: true },
    { key: 'syncInterval', value: '1m' },
    { key: 'lastSyncedAt', value: now - 2 * min },
    { key: 'dailyNoteFolder', value: 'Daily' },
    { key: 'userName', value: 'Alex' },
  ]);
}
