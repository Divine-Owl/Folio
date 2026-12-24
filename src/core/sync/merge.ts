import { diffLines } from 'diff';
import { RemoteFileMeta } from './storageProvider';

export interface ThreeWayMergeResult {
  status: 'clean' | 'conflict';
  /** Merged note content when clean, or untouched local content when conflicted */
  content: string;
  /** Remote note content to save as a conflict copy when status === 'conflict' */
  conflictCopyContent?: string;
}

export interface DuplicateResolution {
  canonical: RemoteFileMeta[];
  duplicates: Array<{ canonical: RemoteFileMeta; duplicate: RemoteFileMeta }>;
}

/**
 * Splits text into lines while preserving consistent newline semantics.
 */
function splitLinesNormalized(text: string): string[] {
  const norm = text.replace(/\r\n/g, '\n');
  if (norm === '') return [];
  return norm.split('\n');
}

interface LineEdit {
  start: number;
  end: number; // exclusive index in baseLines
  replacement: string[];
}

/**
 * Computes minimal base-relative line edits using `diffLines`.
 */
function computeBaseEdits(baseText: string, targetText: string): LineEdit[] {
  const parts = diffLines(baseText.replace(/\r\n/g, '\n'), targetText.replace(/\r\n/g, '\n'));
  const edits: LineEdit[] = [];

  let baseIdx = 0;
  let pendingStart: number | null = null;
  let pendingRemoved = 0;
  let pendingAdded: string[] = [];

  const flush = () => {
    if (pendingStart !== null) {
      edits.push({
        start: pendingStart,
        end: pendingStart + pendingRemoved,
        replacement: pendingAdded,
      });
      pendingStart = null;
      pendingRemoved = 0;
      pendingAdded = [];
    }
  };

  for (const part of parts) {
    const rawLines = part.value.split('\n');
    if (part.value.endsWith('\n')) rawLines.pop();

    if (part.added) {
      if (pendingStart === null) pendingStart = baseIdx;
      pendingAdded.push(...rawLines);
    } else if (part.removed) {
      if (pendingStart === null) pendingStart = baseIdx;
      pendingRemoved += rawLines.length;
      baseIdx += rawLines.length;
    } else {
      flush();
      baseIdx += rawLines.length;
    }
  }
  flush();

  return edits;
}

function editsOverlap(a: LineEdit, b: LineEdit): boolean {
  // Identical pure insertions at the same line position overlap unless identical text
  if (a.start === a.end && b.start === b.end) {
    return a.start === b.start;
  }
  // Insertion touching a modification/deletion range
  if (a.start === a.end) {
    return a.start >= b.start && a.start <= b.end;
  }
  if (b.start === b.end) {
    return b.start >= a.start && b.start <= a.end;
  }
  // Both non-empty ranges: overlap if ranges intersect
  return a.start < b.end && b.start < a.end;
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Offline 3-way line merge comparing `base`, `local`, and `remote`.
 * Guarantees:
 * - Clean non-overlapping edits auto-merge seamlessly.
 * - Identical edits on both sides resolve cleanly.
 * - True collisions NEVER overwrite local writing or inject `<<<<<<<` markers.
 */
export function threeWayMerge(
  base: string | null,
  local: string,
  remote: string
): ThreeWayMergeResult {
  const normLocal = local.replace(/\r\n/g, '\n');
  const normRemote = remote.replace(/\r\n/g, '\n');

  // Identical content on both sides
  if (normLocal === normRemote) {
    return { status: 'clean', content: normLocal };
  }

  // Missing base: cannot safely auto-merge divergent versions
  if (base === null) {
    return {
      status: 'conflict',
      content: normLocal,
      conflictCopyContent: normRemote,
    };
  }

  const normBase = base.replace(/\r\n/g, '\n');

  if (normLocal === normBase) {
    return { status: 'clean', content: normRemote };
  }
  if (normRemote === normBase) {
    return { status: 'clean', content: normLocal };
  }

  const baseLines = splitLinesNormalized(normBase);
  const localEdits = computeBaseEdits(normBase, normLocal);
  const remoteEdits = computeBaseEdits(normBase, normRemote);

  // Build combined non-overlapping edit list
  interface TaggedEdit extends LineEdit {
    side: 'local' | 'remote';
  }
  const mergedEdits: TaggedEdit[] = [];
  let li = 0;
  let ri = 0;

  while (li < localEdits.length && ri < remoteEdits.length) {
    const l = localEdits[li];
    const r = remoteEdits[ri];

    if (editsOverlap(l, r)) {
      // Allow identical convergent edits cleanly
      if (
        l.start === r.start &&
        l.end === r.end &&
        arraysEqual(l.replacement, r.replacement)
      ) {
        mergedEdits.push({ ...l, side: 'local' });
        li++;
        ri++;
        continue;
      }
      // True collision — NEVER inject conflict markers into user's note
      return {
        status: 'conflict',
        content: normLocal,
        conflictCopyContent: normRemote,
      };
    }

    if (l.end < r.start || (l.end === r.start && l.start < r.start)) {
      mergedEdits.push({ ...l, side: 'local' });
      li++;
    } else {
      mergedEdits.push({ ...r, side: 'remote' });
      ri++;
    }
  }

  while (li < localEdits.length) {
    mergedEdits.push({ ...localEdits[li], side: 'local' });
    li++;
  }
  while (ri < remoteEdits.length) {
    mergedEdits.push({ ...remoteEdits[ri], side: 'remote' });
    ri++;
  }

  // Reconstruct merged document in order
  const out: string[] = [];
  let cursor = 0;
  for (const edit of mergedEdits) {
    while (cursor < edit.start && cursor < baseLines.length) {
      out.push(baseLines[cursor]);
      cursor++;
    }
    out.push(...edit.replacement);
    cursor = edit.end;
  }
  while (cursor < baseLines.length) {
    out.push(baseLines[cursor]);
    cursor++;
  }

  let mergedText = out.join('\n');
  // Preserve trailing newline if either changed side ended with one and base did
  if (
    (normLocal.endsWith('\n') || normRemote.endsWith('\n')) &&
    mergedText.length > 0 &&
    !mergedText.endsWith('\n')
  ) {
    mergedText += '\n';
  }

  return {
    status: 'clean',
    content: mergedText,
  };
}

/**
 * Resolves duplicate remote files sharing the same vault path.
 * Keeps the oldest `remoteId` (by createdTime, then lexicographical id) as canonical
 * and routes newer duplicates to conflict copies.
 */
export function resolveDuplicateRemoteFiles(files: RemoteFileMeta[]): DuplicateResolution {
  const byPath = new Map<string, RemoteFileMeta[]>();
  for (const f of files) {
    if (f.trashed) continue;
    const key = normalizeVaultPath(f.path).toLowerCase();
    const bucket = byPath.get(key) ?? [];
    bucket.push(f);
    byPath.set(key, bucket);
  }

  const canonical: RemoteFileMeta[] = [];
  const duplicates: Array<{ canonical: RemoteFileMeta; duplicate: RemoteFileMeta }> = [];

  for (const bucket of byPath.values()) {
    bucket.sort((a, b) => {
      const ta = a.createdTime ? Date.parse(a.createdTime) : Number.MAX_SAFE_INTEGER;
      const tb = b.createdTime ? Date.parse(b.createdTime) : Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return a.id.localeCompare(b.id);
    });
    const winner = bucket[0];
    canonical.push(winner);
    for (let i = 1; i < bucket.length; i++) {
      duplicates.push({ canonical: winner, duplicate: bucket[i] });
    }
  }

  return { canonical, duplicates };
}

/**
 * Edit vs Delete protection: always preserves newer writing instead of silently deleting.
 */
export function resolveEditVsDelete(params: {
  localModifiedSinceBase: boolean;
  localExists: boolean;
  remoteDeleted: boolean;
}): 'preserve_local' | 'delete_local' | 'noop' {
  if (!params.remoteDeleted) return 'noop';
  if (!params.localExists) return 'noop';
  if (params.localModifiedSinceBase) {
    return 'preserve_local';
  }
  return 'delete_local';
}

/**
 * Formats `<Name> (conflict <YYYY-MM-DD>).md` preserving parent folder path.
 */
export function makeConflictCopyPath(originalPath: string, dateIso: string): string {
  const safe = normalizeVaultPath(originalPath);
  const slash = safe.lastIndexOf('/');
  const dir = slash !== -1 ? safe.slice(0, slash + 1) : '';
  const fileName = slash !== -1 ? safe.slice(slash + 1) : safe;
  const stem = fileName.replace(/\.md$/i, '');
  return `${dir}${stem} (conflict ${dateIso}).md`;
}

/**
 * Normalizes a vault path from remote metadata, neutralizing any traversal segments.
 */
export function normalizeVaultPath(rawPath: string): string {
  const parts = rawPath
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return parts.join('/');
}
