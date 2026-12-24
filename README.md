# Lumina Vault

Local-first Markdown knowledge workspace built with **React**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **CodeMirror 6**, **Dexie.js (IndexedDB)**, **MiniSearch**, **Mermaid**, **KaTeX**, and **JSZip**.

Everything persists locally in IndexedDB inside the browser. Optional cloud sync targets Google Drive's hidden `appDataFolder`, and a companion **Windows Local MCP Bridge** can connect directly to the same vault schema after exporting this repository to GitHub.

---

## Architecture & `src/core/` Boundary (Mobile Phase 2 Ready)

All platform-agnostic domain logic, storage interfaces, sync math, search indexing, and archive serialization live under **`src/core/`** with zero React or layout-component coupling:

```text
src/core/
├── types.ts              # Canonical records (NoteRecord, SnapshotRecord, SyncStateRecord, McpLogRecord, AttachmentRecord, MetaRecord)
├── db.ts                 # Dexie IndexedDB schema (LuminaVaultDB v2)
├── vaultService.ts       # CRUD, link refactoring, snapshots, Trash, MCP approve/reject, ZIP export & folder/ZIP import
├── vaultArchive.ts       # Pure JSZip archive builder/parser & common-root path stripping (node:test verified)
├── parser.ts             # YAML frontmatter parse/serialize, [[wiki-link]], #tag, task, heading, SHA-256 hash helpers
├── search.ts             # MiniSearch full-text index & operator parser (tag:, path:, file:, prop:, task:, -exclude, "exact")
├── dbView.ts             # Pure database filter/sort engine for Table / Kanban / Cards views
├── templates.ts          # Template variable renderer & 14-day daily streak calculator
├── diff.ts               # Line diff engine (split & unified views)
├── codeHighlight.ts      # Lightweight syntax tokenizer for fenced code blocks
├── seed.ts               # First-boot sample vault (runs only when DB is empty)
└── sync/
    ├── storageProvider.ts # Abstract async cloud adapter interface
    ├── gdrive.ts          # Google Drive REST API v3 implementation (GIS in-memory OAuth)
    ├── merge.ts           # Pure 3-way merge, duplicate resolution, edit-vs-delete conflict handling
    └── syncEngine.ts      # Debounced push, polling, conflict detection, and status snapshots
```

For **Phase 2 (Mobile / Capacitor / React Native)**, reuse `src/core/` directly and swap only the persistence/crypto/file-picker adapters and UI shell under `src/components/`.

---

## `StorageProvider` Contract & Google Drive `appDataFolder` Format

Defined in `src/core/sync/storageProvider.ts`:

```ts
export interface StorageProvider {
  initCursor(): Promise<string>;
  listAll(): Promise<RemoteFileMeta[]>;
  listChanges(pageToken: string): Promise<RemoteChangeBatch>;
  download(remoteId: string): Promise<string>;
  reserveId(): Promise<string>;
  create(params: {
    id?: string;
    path: string;
    content: string;
    contentHash: string;
    deviceId: string;
  }): Promise<RemoteFileMeta>;
  update(params: {
    id: string;
    path: string;
    content: string;
    contentHash: string;
    deviceId: string;
  }): Promise<RemoteFileMeta>;
  delete(remoteId: string): Promise<void>;
  getQuota(): Promise<{ quota: StorageQuota; profile: AccountProfile }>;
}
```

### Flat-Path Storage Format (`drive.appdata`)

Implemented in `src/core/sync/gdrive.ts` using OAuth scope `https://www.googleapis.com/auth/drive.appdata` (access token kept strictly in JS memory via Google Identity Services):

- **No nested Drive folders.** Every note is stored flat with:
  - `parents: ["appDataFolder"]`
  - `name`: full vault-relative path (e.g., `"Projects/Alpha/Launch Plan.md"`)
  - `mimeType: "text/markdown"`
  - `appProperties`: `{ h: "<hex-sha256-prefix-48>", d: "<short-device-id>" }` (well under Google Drive's 124-byte `key + value` limit)
- Always query with plural `spaces=appDataFolder` on `files.list` / `changes.list` / `changes.startPageToken`.
- Always reserve IDs with singular `space=appDataFolder` via `files/generateIds?count=1&space=appDataFolder` and persist `remoteId` locally *before* multipart upload so retries never create duplicates.
- Incremental polling persists `drivePageToken` in `meta`.
- Retries use exponential backoff with jitter on HTTP `403`, `429`, and `5xx`.

---

## Local MCP Companion Schema

The browser PWA pairs with a standalone **Windows Local MCP Companion** (`stdio` / `Streamable HTTP`) accessing the same Google Drive `appDataFolder` vault layout.

### Endpoint & Auth (`meta` table keys)

| `meta.key` | Type | Default | Description |
| --- | --- | --- | --- |
| `mcpEnabled` | `boolean` | `true` | Master bridge enable toggle |
| `mcpToken` | `string` | `mcp_live_8f3a9d2c` | Locally generated Bearer token sent via `Authorization: Bearer <token>` |
| `mcpFolderPerms` | `Record<string, 'rw' \| 'ro' \| 'hidden'>` | `{ "Projects/": "rw", "Daily/": "rw", "Meetings/": "rw", "Knowledge/": "rw", "Private/": "hidden", "Templates/": "ro" }` | Top-level folder access control (keys end with `/`) |
| `mcpProposeOnly` | `boolean` | `true` | Require user diff approval before applying edits |
| `mcpAllowSemantic` | `boolean` | `true` | Allow semantic / full-text search tool calls |

Default loopback endpoint:

```text
http://127.0.0.1:41234/mcp
```

*Agent deletions sent to Trash are locked ON in the UI.*

### `mcpLogs` Table Schema (`LuminaVaultDB.mcpLogs`)

```ts
export interface McpLogRecord {
  id: string;
  timestamp: number;
  agentName: string;              // e.g. "Claude Desktop", "Cursor", "Claude Code"
  tool: string;                   // e.g. "propose_note_edit", "read_note"
  targetPath: string;             // Relative vault path, e.g. "Projects/Alpha/Launch Plan.md"
  status: 'applied' | 'pending' | 'rejected';
  reason: string;
  originalContent: string;        // Full raw Markdown (including YAML frontmatter)
  proposedContent: string;        // Full proposed Markdown for side-by-side / unified diff review
}
```

Approving a `pending` record automatically creates a `'pre-mcp'` snapshot in `snapshots`, updates the target note in IndexedDB (re-indexing search, tags, and backlinks), and sets `status: 'applied'`.

---

## Export / Import Round-Trip

- **Export Vault as ZIP**: Writes every non-trashed note to its exact `note.path` with raw YAML frontmatter preserved verbatim, plus all `attachments/` entries as base64 files.
- **Import Folder / Import ZIP**: Supports both directory uploads (`webkitdirectory`, preserving exact `webkitRelativePath` folders after stripping a single shared wrapper directory) and `.zip` archives exported by Lumina Vault. Rebuilds YAML frontmatter, tags, `[[wiki-links]]`, word counts, content hashes, and the MiniSearch index on import.

---

## Development & Tests

```bash
npm install
npm run dev       # Starts Vite + Express dev server on http://localhost:3000
npm run build     # Production build
npm run lint      # TypeScript check (tsc --noEmit)

# Core unit tests (search, 3-way merge, templates/streaks, database views, ZIP round-trip)
npx tsx --test src/core/search.test.ts src/core/sync/merge.test.ts src/core/templates.test.ts src/core/dbView.test.ts src/core/vaultArchive.test.ts
```
