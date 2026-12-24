import { db } from './db';
import {
  computeContentHash,
  countWords,
  extractTags,
  extractWikiLinks,
  getFileNameFromPath,
  getTodayIso,
  parseFrontmatter,
  serializeFrontmatter,
} from './parser';
import { renderTemplateBody } from './templates';
import {
  buildVaultZip,
  parseVaultZip,
  splitVaultNotePath,
  stripSingleCommonRoot,
} from './vaultArchive';
import {
  AttachmentRecord,
  FrontmatterMap,
  McpLogRecord,
  NoteRecord,
  SnapshotRecord,
} from './types';

function makeId(prefix = 'note'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createNote(params: {
  title: string;
  folder?: string;
  content?: string;
  frontmatter?: FrontmatterMap;
  pinned?: boolean;
}): Promise<NoteRecord> {
  const cleanTitle = params.title.trim() || 'Untitled';
  const cleanFolder = (params.folder ?? '').replace(/^\/+|\/+$/g, '');
  let basePath = cleanFolder ? `${cleanFolder}/${cleanTitle}.md` : `${cleanTitle}.md`;

  // Ensure unique path
  let suffix = 1;
  let candidateTitle = cleanTitle;
  while (await db.notes.where('path').equals(basePath).first()) {
    suffix++;
    candidateTitle = `${cleanTitle} ${suffix}`;
    basePath = cleanFolder ? `${cleanFolder}/${candidateTitle}.md` : `${candidateTitle}.md`;
  }

  let body = params.content ?? `## Overview\n\nStart writing in **${candidateTitle}**…\n`;
  if (params.frontmatter && Object.keys(params.frontmatter).length > 0 && !body.startsWith('---')) {
    body = serializeFrontmatter(params.frontmatter, body);
  }

  const now = Date.now();
  const { frontmatter } = parseFrontmatter(body);
  const note: NoteRecord = {
    id: makeId('note'),
    path: basePath,
    title: candidateTitle,
    content: body,
    contentHash: await computeContentHash(body),
    frontmatter,
    tags: extractTags(body, frontmatter),
    links: extractWikiLinks(body),
    wordCount: countWords(body),
    pinned: params.pinned ?? false,
    trashed: false,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.notes.put(note);
  await db.syncState.put({
    path: note.path,
    remoteId: null,
    remoteRev: null,
    lastSyncedHash: null,
    baseContent: note.content,
    status: 'pending_push',
  });
  return note;
}

export async function updateNoteContent(id: string, content: string): Promise<NoteRecord | undefined> {
  const existing = await db.notes.get(id);
  if (!existing) return undefined;
  const { frontmatter } = parseFrontmatter(content);
  const contentHash = await computeContentHash(content);
  const updated: NoteRecord = {
    ...existing,
    content,
    contentHash,
    frontmatter,
    tags: extractTags(content, frontmatter),
    links: extractWikiLinks(content),
    wordCount: countWords(content),
    updatedAt: Date.now(),
  };
  await db.notes.put(updated);
  const existingSync = await db.syncState.get(updated.path);
  await db.syncState.put({
    path: updated.path,
    remoteId: existingSync?.remoteId ?? null,
    remoteRev: existingSync?.remoteRev ?? null,
    lastSyncedHash: existingSync?.lastSyncedHash ?? null,
    baseContent: existingSync?.baseContent ?? existing.content,
    status: existingSync?.status === 'conflict' ? 'conflict' : 'pending_push',
  });
  return updated;
}

export async function updateNoteFrontmatter(
  id: string,
  frontmatter: FrontmatterMap
): Promise<NoteRecord | undefined> {
  const existing = await db.notes.get(id);
  if (!existing) return undefined;
  const { body } = parseFrontmatter(existing.content);
  const nextContent = serializeFrontmatter(frontmatter, body);
  return updateNoteContent(id, nextContent);
}

export async function toggleTaskInNote(
  noteId: string,
  lineIndex: number
): Promise<NoteRecord | undefined> {
  const note = await db.notes.get(noteId);
  if (!note) return undefined;
  const lines = note.content.split(/\r?\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) return undefined;
  const line = lines[lineIndex];
  const nextLine = line.replace(/^(\s*[-*]\s+\[)([ xX])(\])/, (_, pre, mark, post) => {
    return `${pre}${mark.trim() === '' ? 'x' : ' '}${post}`;
  });
  if (nextLine === line) return note;
  lines[lineIndex] = nextLine;
  return updateNoteContent(noteId, lines.join('\n'));
}

export async function appendTaskToNote(
  noteId: string,
  taskText: string,
  dueDate?: string | null
): Promise<NoteRecord | undefined> {
  const note = await db.notes.get(noteId);
  if (!note) return undefined;
  const suffix = dueDate ? ` @due(${dueDate})` : '';
  const newLine = `- [ ] ${taskText.trim()}${suffix}`;
  const trimmed = note.content.trimEnd();
  return updateNoteContent(noteId, `${trimmed}\n${newLine}\n`);
}

export async function togglePinNote(id: string): Promise<NoteRecord | undefined> {
  const note = await db.notes.get(id);
  if (!note) return undefined;
  const updated = { ...note, pinned: !note.pinned, updatedAt: Date.now() };
  await db.notes.put(updated);
  return updated;
}

export async function duplicateNote(id: string): Promise<NoteRecord | undefined> {
  const note = await db.notes.get(id);
  if (!note) return undefined;
  const parts = note.path.split('/');
  const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
  return createNote({
    title: `${note.title} Copy`,
    folder,
    content: note.content,
  });
}

export interface RenameRefactorResult {
  note: NoteRecord;
  updatedLinksCount: number;
  undo: () => Promise<void>;
}

/**
 * Renames or moves a note and automatically refactors all [[wiki-links]] across the vault.
 */
export async function renameOrMoveNote(
  id: string,
  newTitle: string,
  newFolder?: string
): Promise<RenameRefactorResult | null> {
  const existing = await db.notes.get(id);
  if (!existing) return null;

  const oldTitle = existing.title;
  const oldPath = existing.path;
  const oldPathNoExt = oldPath.replace(/\.md$/i, '');

  const currentFolder = oldPath.includes('/')
    ? oldPath.split('/').slice(0, -1).join('/')
    : '';
  const targetFolder =
    newFolder !== undefined ? newFolder.replace(/^\/+|\/+$/g, '') : currentFolder;
  const cleanTitle = newTitle.trim() || oldTitle;
  const targetPath = targetFolder ? `${targetFolder}/${cleanTitle}.md` : `${cleanTitle}.md`;

  if (targetPath === oldPath && cleanTitle === oldTitle) {
    return null;
  }

  // Backup for Undo
  const allNotes = await db.notes.toArray();
  const backups: Array<{ id: string; content: string; path: string; title: string; links: string[] }> = [];
  let updatedLinksCount = 0;

  // Update path/title on the note itself
  const nextNote: NoteRecord = {
    ...existing,
    path: targetPath,
    title: cleanTitle,
    updatedAt: Date.now(),
  };

  backups.push({
    id: existing.id,
    content: existing.content,
    path: oldPath,
    title: oldTitle,
    links: existing.links,
  });

  await db.notes.put(nextNote);

  // Move sync state key if path changed
  const oldSyncSnapshot = targetPath !== oldPath ? await db.syncState.get(oldPath) : undefined;
  if (targetPath !== oldPath && oldSyncSnapshot) {
    await db.syncState.delete(oldPath);
    await db.syncState.put({ ...oldSyncSnapshot, path: targetPath, status: 'pending_push' });
  }

  // Refactor [[Old Title]] / [[Old Path]] across every note
  const titleRe = new RegExp(`\\[\\[${escapeRegExp(oldTitle)}(#[^\\]|]+)?(\\|[^\\]]+)?\\]\\]`, 'g');
  const pathRe = new RegExp(`\\[\\[${escapeRegExp(oldPathNoExt)}(#[^\\]|]+)?(\\|[^\\]]+)?\\]\\]`, 'g');

  for (const other of allNotes) {
    if (other.id === existing.id) continue;
    let countInNote = 0;
    let updatedContent = other.content.replace(titleRe, (_, heading = '', alias = '') => {
      countInNote++;
      return `[[${cleanTitle}${heading}${alias}]]`;
    });
    if (oldPathNoExt !== oldTitle) {
      const nextTargetNoExt = targetPath.replace(/\.md$/i, '');
      updatedContent = updatedContent.replace(pathRe, (_, heading = '', alias = '') => {
        countInNote++;
        return `[[${nextTargetNoExt}${heading}${alias}]]`;
      });
    }
    if (countInNote > 0) {
      backups.push({
        id: other.id,
        content: other.content,
        path: other.path,
        title: other.title,
        links: other.links,
      });
      updatedLinksCount += countInNote;
      const hash = await computeContentHash(updatedContent);
      await db.notes.put({
        ...other,
        content: updatedContent,
        contentHash: hash,
        links: extractWikiLinks(updatedContent),
        updatedAt: Date.now(),
      });
    }
  }

  const undo = async () => {
    for (const b of backups) {
      const current = await db.notes.get(b.id);
      if (!current) continue;
      await db.notes.put({
        ...current,
        path: b.path,
        title: b.title,
        content: b.content,
        links: b.links,
        contentHash: await computeContentHash(b.content),
        updatedAt: Date.now(),
      });
    }
    if (targetPath !== oldPath && oldSyncSnapshot) {
      await db.syncState.delete(targetPath);
      await db.syncState.put(oldSyncSnapshot);
    }
  };

  return { note: nextNote, updatedLinksCount, undo };
}

export async function linkUnlinkedMention(
  sourceNoteId: string,
  targetTitle: string
): Promise<NoteRecord | undefined> {
  const note = await db.notes.get(sourceNoteId);
  if (!note) return undefined;
  const re = new RegExp(`(?<!\\[\\[)\\b(${escapeRegExp(targetTitle)})\\b(?!\\]\\])`, 'i');
  const nextContent = note.content.replace(re, `[[${targetTitle}]]`);
  if (nextContent === note.content) return note;
  return updateNoteContent(sourceNoteId, nextContent);
}

export async function trashNote(id: string): Promise<void> {
  const note = await db.notes.get(id);
  if (!note) return;
  await db.notes.put({ ...note, trashed: true, deletedAt: Date.now(), updatedAt: Date.now() });
}

export async function restoreNoteFromTrash(id: string): Promise<void> {
  const note = await db.notes.get(id);
  if (!note) return;
  await db.notes.put({ ...note, trashed: false, deletedAt: null, updatedAt: Date.now() });
}

export async function deleteNotePermanently(id: string): Promise<void> {
  const note = await db.notes.get(id);
  if (note) {
    await db.syncState.delete(note.path);
  }
  await db.notes.delete(id);
  await db.snapshots.where('noteId').equals(id).delete();
}

export async function emptyTrash(): Promise<void> {
  const trashed = await db.notes.filter((n) => n.trashed).toArray();
  for (const n of trashed) {
    await deleteNotePermanently(n.id);
  }
}

export async function createSnapshot(
  note: NoteRecord,
  reason: SnapshotRecord['reason'],
  label?: string
): Promise<SnapshotRecord> {
  const snap: SnapshotRecord = {
    id: makeId('snap'),
    noteId: note.id,
    notePath: note.path,
    content: note.content,
    reason,
    label,
    createdAt: Date.now(),
  };
  await db.snapshots.put(snap);
  return snap;
}

export async function restoreSnapshot(snapshotId: string): Promise<NoteRecord | undefined> {
  const snap = await db.snapshots.get(snapshotId);
  if (!snap) return undefined;
  const note = await db.notes.get(snap.noteId);
  if (!note) return undefined;
  await createSnapshot(note, 'auto', 'Before restore');
  return updateNoteContent(note.id, snap.content);
}

export async function approveMcpLog(logId: string, overrideContent?: string): Promise<void> {
  const log = await db.mcpLogs.get(logId);
  if (!log) return;
  const target = await db.notes.where('path').equals(log.targetPath).first();
  if (target) {
    await createSnapshot(target, 'pre-mcp', `${log.agentName} · Pre-MCP Snapshot`);
    await updateNoteContent(target.id, overrideContent ?? log.proposedContent);
  }
  await db.mcpLogs.put({ ...log, status: 'applied' });
}

export async function rejectMcpLog(logId: string): Promise<void> {
  const log = await db.mcpLogs.get(logId);
  if (!log) return;
  await db.mcpLogs.put({ ...log, status: 'rejected' });
}

export async function simulateMcpProposal(note: NoteRecord): Promise<McpLogRecord> {
  const lines = note.content.split(/\r?\n/);
  const addition = `- [ ] Review agent-generated summary for [[${note.title}]] @due(${getTodayIso()}) #agents`;
  const proposed = `${lines.join('\n').trimEnd()}\n\n${addition}\n`;
  const log: McpLogRecord = {
    id: makeId('mcp'),
    timestamp: Date.now(),
    agentName: 'Claude Code',
    tool: 'propose_note_edit',
    targetPath: note.path,
    status: 'pending',
    reason: `Suggested adding a follow-up review task to ${note.title}.`,
    originalContent: note.content,
    proposedContent: proposed,
  };
  await db.mcpLogs.put(log);
  return log;
}

export async function ensureDailyNote(isoDate: string): Promise<NoteRecord> {
  const path = `Daily/${isoDate}.md`;
  const existing = await db.notes.where('path').equals(path).first();
  if (existing) {
    if (existing.trashed) {
      await restoreNoteFromTrash(existing.id);
      return { ...existing, trashed: false, deletedAt: null };
    }
    return existing;
  }
  const template = await db.notes.where('path').equals('Templates/Daily Note Template.md').first();
  const baseBody = template
    ? renderTemplateBody(template.content, { title: isoDate, dateIso: isoDate })
    : `## Top 3 Priorities\n\n- [ ] \n\n## Notes & Log\n\n\n## Evening Reflection\n\n`;
  const content = serializeFrontmatter(
    { type: 'daily', date: isoDate, tags: ['daily', 'journal'] },
    baseBody
  );
  return createNote({ title: isoDate, folder: 'Daily', content });
}

export async function saveAttachmentFile(
  file: File | Blob,
  customName?: string
): Promise<AttachmentRecord> {
  const mimeType = file.type || 'image/png';
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
  };
  const fallbackExt = extMap[mimeType] || 'png';
  const rawName =
    customName ||
    ('name' in file && typeof file.name === 'string' && file.name.trim()
      ? file.name.trim()
      : `pasted-image-${Date.now().toString(36)}.${fallbackExt}`);
  const sanitizedBase = rawName.replace(/[^a-zA-Z0-9._-]/g, '-');
  let candidateName = sanitizedBase.includes('.') ? sanitizedBase : `${sanitizedBase}.${fallbackExt}`;
  let path = `attachments/${candidateName}`;

  let suffix = 1;
  while (await db.attachments.where('path').equals(path).first()) {
    suffix++;
    const dot = candidateName.lastIndexOf('.');
    const stem = dot > 0 ? candidateName.slice(0, dot) : candidateName;
    const ext = dot > 0 ? candidateName.slice(dot) : '';
    candidateName = `${stem}-${suffix}${ext}`;
    path = `attachments/${candidateName}`;
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read attachment'));
    reader.readAsDataURL(file);
  });

  const record: AttachmentRecord = {
    id: makeId('att'),
    name: candidateName,
    path,
    mimeType,
    dataUrl,
    size: file.size,
    createdAt: Date.now(),
  };

  await db.attachments.put(record);
  return record;
}

export async function exportVaultAsZip(): Promise<void> {
  const [notes, attachments] = await Promise.all([
    db.notes.filter((n) => !n.trashed).toArray(),
    db.attachments.toArray(),
  ]);
  const zip = buildVaultZip(notes, attachments);
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lumina-vault-${getTodayIso()}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function importMarkdownFiles(files: FileList): Promise<number> {
  const fileArr = Array.from(files);
  const nonZipFiles = fileArr.filter((f) => !/\.zip$/i.test(f.name));
  const zipFiles = fileArr.filter((f) => /\.zip$/i.test(f.name));

  let count = 0;

  // 1. Restore any exported .zip vault archives with exact folder paths, YAML frontmatter, and attachments
  for (const zipFile of zipFiles) {
    const parsed = await parseVaultZip(zipFile);
    for (const att of parsed.attachments) {
      const existing = await db.attachments.where('path').equals(att.path).first();
      if (!existing) {
        const dataUrl = `data:${att.mimeType};base64,${att.base64}`;
        const approxSize = Math.floor((att.base64.length * 3) / 4);
        await db.attachments.put({
          id: makeId('att'),
          name: att.name,
          path: att.path,
          mimeType: att.mimeType,
          dataUrl,
          size: approxSize,
          createdAt: Date.now(),
        });
      }
    }
    for (const entry of parsed.notes) {
      await createNote({
        title: entry.title,
        folder: entry.folder,
        content: entry.content,
      });
      count++;
    }
  }

  // 2. Restore loose files or full folder imports (preserving webkitRelativePath structure)
  const rawPaths = nonZipFiles.map((f) =>
    f.webkitRelativePath && f.webkitRelativePath.trim() ? f.webkitRelativePath : f.name
  );
  const relPaths = stripSingleCommonRoot(rawPaths);

  for (let i = 0; i < nonZipFiles.length; i++) {
    const file = nonZipFiles[i];
    const relPath = relPaths[i];
    if (file.type.startsWith('image/')) {
      await saveAttachmentFile(file);
      continue;
    }
    if (!/\.(md|markdown|txt)$/i.test(file.name)) continue;
    const text = await file.text();
    const hasDir = relPath.includes('/');
    const { folder, title } = hasDir
      ? splitVaultNotePath(relPath)
      : { folder: 'Imported', title: getFileNameFromPath(file.name) };
    await createNote({ title, folder, content: text });
    count++;
  }

  return count;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key);
  return row ? (row.value as T) : fallback;
}

export async function clearAndReseedVault(): Promise<void> {
  await db.notes.clear();
  await db.snapshots.clear();
  await db.syncState.clear();
  await db.mcpLogs.clear();
  await db.attachments.clear();
  await db.meta.clear();
}
