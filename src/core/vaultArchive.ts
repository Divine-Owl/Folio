import JSZip from 'jszip';
import { getFileNameFromPath, getFolderFromPath } from './parser';

export interface ArchiveNoteEntry {
  /** Normalized vault-relative folder path ("" for root, e.g. "Projects/Alpha") */
  folder: string;
  /** File stem without .md extension */
  title: string;
  /** Raw Markdown content including YAML frontmatter */
  content: string;
}

export interface ArchiveAttachmentEntry {
  /** Vault-relative attachment path (e.g. "attachments/diagram.png") */
  path: string;
  name: string;
  mimeType: string;
  base64: string;
}

function normalizeSlashPath(raw: string): string {
  return raw
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')
    .trim();
}

function isHiddenOrIgnoredPath(path: string): boolean {
  const parts = path.split('/');
  return parts.some(
    (p) =>
      p === '' ||
      p === '.' ||
      p === '..' ||
      p === '__MACOSX' ||
      p.startsWith('.')
  );
}

/**
 * Strips a single shared top-level wrapper folder when all paths originate
 * from a single picked directory (e.g. "MyVault/Projects/A.md" -> "Projects/A.md").
 */
export function stripSingleCommonRoot(paths: string[]): string[] {
  const normalized = paths.map(normalizeSlashPath);
  if (normalized.length === 0) return [];
  const withDir = normalized.filter((p) => p.includes('/'));
  if (withDir.length !== normalized.length) {
    return normalized;
  }
  const firstRoot = withDir[0].split('/')[0];
  const allShareRoot = withDir.every((p) => p.split('/')[0] === firstRoot);
  if (!allShareRoot) return normalized;
  return normalized.map((p) => p.slice(firstRoot.length + 1));
}

/**
 * Converts a relative vault file path (e.g. "Projects/Alpha/Launch Plan.md")
 * into folder + title components without losing nested structure.
 */
export function splitVaultNotePath(relPath: string): { folder: string; title: string } {
  const clean = normalizeSlashPath(relPath);
  const folder = getFolderFromPath(clean);
  const title = getFileNameFromPath(clean);
  return { folder, title };
}

export function guessMimeType(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
}

/**
 * Builds an in-memory JSZip archive preserving exact folder paths,
 * YAML frontmatter, and base64 attachments.
 */
export function buildVaultZip(
  notes: Array<{ path: string; content: string }>,
  attachments: Array<{ path: string; dataUrl: string }> = []
): JSZip {
  const zip = new JSZip();
  for (const note of notes) {
    const cleanPath = normalizeSlashPath(note.path);
    if (!cleanPath || isHiddenOrIgnoredPath(cleanPath)) continue;
    zip.file(cleanPath, note.content);
  }
  for (const att of attachments) {
    const cleanPath = normalizeSlashPath(att.path);
    if (!cleanPath || isHiddenOrIgnoredPath(cleanPath)) continue;
    const base64 = att.dataUrl.split(',')[1];
    if (base64) {
      zip.file(cleanPath, base64, { base64: true });
    }
  }
  return zip;
}

/**
 * Parses a ZIP buffer/blob/ArrayBuffer exported by Lumina Vault (or any Obsidian-style
 * Markdown vault archive) into structured note and attachment entries preserving exact
 * relative folder paths and YAML frontmatter.
 */
export async function parseVaultZip(
  input: ArrayBuffer | Uint8Array | Blob
): Promise<{ notes: ArchiveNoteEntry[]; attachments: ArchiveAttachmentEntry[] }> {
  const zip = await JSZip.loadAsync(input);
  const candidateEntries = Object.values(zip.files).filter((entry) => {
    if (entry.dir) return false;
    const clean = normalizeSlashPath(entry.name);
    if (!clean || isHiddenOrIgnoredPath(clean)) return false;
    return /\.(md|markdown|txt)$/i.test(clean) || /\.(png|jpe?g|webp|gif|svg)$/i.test(clean);
  });

  const strippedPaths = stripSingleCommonRoot(candidateEntries.map((e) => e.name));
  const notes: ArchiveNoteEntry[] = [];
  const attachments: ArchiveAttachmentEntry[] = [];

  for (let i = 0; i < candidateEntries.length; i++) {
    const entry = candidateEntries[i];
    const relPath = strippedPaths[i];
    if (/\.(md|markdown|txt)$/i.test(relPath)) {
      const content = await entry.async('string');
      const { folder, title } = splitVaultNotePath(relPath);
      notes.push({ folder, title, content });
    } else {
      const base64 = await entry.async('base64');
      const name = relPath.split('/').pop() || relPath;
      attachments.push({
        path: relPath.startsWith('attachments/') ? relPath : `attachments/${name}`,
        name,
        mimeType: guessMimeType(name),
        base64,
      });
    }
  }

  return { notes, attachments };
}
