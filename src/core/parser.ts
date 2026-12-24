import { FrontmatterMap, HeadingItem, ParsedTask, PropertyValue } from './types';

export interface ParsedDocument {
  frontmatter: FrontmatterMap;
  body: string;
  hasFrontmatter: boolean;
  rawFrontmatter: string;
}

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function parseScalar(raw: string): PropertyValue {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseFrontmatter(content: string): ParsedDocument {
  const match = content.match(FRONTMATTER_REGEX);
  if (!match) {
    return { frontmatter: {}, body: content, hasFrontmatter: false, rawFrontmatter: '' };
  }
  const rawYaml = match[1];
  const body = content.slice(match[0].length);
  const frontmatter: FrontmatterMap = {};
  const lines = rawYaml.split(/\r?\n/);

  let currentArrayKey: string | null = null;
  for (const line of lines) {
    const arrayItem = line.match(/^\s+-\s+(.*)$/);
    if (arrayItem && currentArrayKey) {
      const existing = frontmatter[currentArrayKey];
      const itemVal = arrayItem[1].trim().replace(/^['"]|['"]$/g, '');
      if (Array.isArray(existing)) {
        existing.push(itemVal);
      } else {
        frontmatter[currentArrayKey] = [itemVal];
      }
      continue;
    }

    currentArrayKey = null;
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].trim();
    const valRaw = kv[2].trim();
    if (valRaw === '') {
      frontmatter[key] = [];
      currentArrayKey = key;
    } else {
      frontmatter[key] = parseScalar(valRaw);
    }
  }

  return { frontmatter, body, hasFrontmatter: true, rawFrontmatter: rawYaml };
}

function serializeScalar(value: PropertyValue): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    return `[${value.map((v) => v.trim()).filter(Boolean).join(', ')}]`;
  }
  if (/[:#[\]{},&*?|<>=!%@`]|^\s|\s$/.test(value)) {
    return `"${value.replace(/"/g, '\\"')}"`;
  }
  return value;
}

export function serializeFrontmatter(frontmatter: FrontmatterMap, body: string): string {
  const keys = Object.keys(frontmatter).filter((k) => k.trim().length > 0);
  if (keys.length === 0) {
    return body.replace(/^\r?\n/, '');
  }
  const yamlLines = keys.map((key) => `${key}: ${serializeScalar(frontmatter[key])}`);
  const cleanBody = body.startsWith('\n') ? body.slice(1) : body;
  return `---\n${yamlLines.join('\n')}\n---\n${cleanBody}`;
}

export function extractWikiLinks(content: string): string[] {
  const { body } = parseFrontmatter(content);
  const withoutCode = stripCodeBlocks(body);
  const regex = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  const set = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutCode)) !== null) {
    const target = match[1].trim();
    if (target) set.add(target);
  }
  return Array.from(set);
}

export function stripCodeBlocks(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]+`/g, '');
}

export function extractTags(content: string, frontmatter?: FrontmatterMap): string[] {
  const set = new Set<string>();
  const fm = frontmatter ?? parseFrontmatter(content).frontmatter;
  const fmTags = fm.tags;
  if (Array.isArray(fmTags)) {
    fmTags.forEach((t) => {
      const cleaned = String(t).replace(/^#/, '').trim();
      if (cleaned) set.add(cleaned);
    });
  } else if (typeof fmTags === 'string' && fmTags.trim()) {
    fmTags.split(/[,\s]+/).forEach((t) => {
      const cleaned = t.replace(/^#/, '').trim();
      if (cleaned) set.add(cleaned);
    });
  }

  const { body } = parseFrontmatter(content);
  const withoutCode = stripCodeBlocks(body);
  const tagRegex = /(?:^|[\s(])#([A-Za-z][A-Za-z0-9_/-]*)/g;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(withoutCode)) !== null) {
    const tag = match[1].trim();
    if (tag && !/^\d+$/.test(tag)) {
      set.add(tag);
    }
  }
  return Array.from(set).sort();
}

export function extractHeadings(content: string): HeadingItem[] {
  const { body } = parseFrontmatter(content);
  const lines = body.split(/\r?\n/);
  const headings: HeadingItem[] = [];
  let inFence = false;

  lines.forEach((line, idx) => {
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (m) {
      const text = m[2].trim();
      headings.push({
        level: m[1].length,
        text,
        lineIndex: idx,
        slug: text
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .replace(/\s+/g, '-'),
      });
    }
  });
  return headings;
}

export function extractTasksFromNote(note: {
  id: string;
  path: string;
  title: string;
  content: string;
}): ParsedTask[] {
  const lines = note.content.split(/\r?\n/);
  const tasks: ParsedTask[] = [];
  let inFrontmatter = lines[0]?.trim() === '---';
  let inFence = false;

  lines.forEach((line, idx) => {
    if (idx > 0 && inFrontmatter && line.trim() === '---') {
      inFrontmatter = false;
      return;
    }
    if (inFrontmatter) return;
    if (/^```/.test(line.trim())) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    const m = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (!m) return;

    const completed = m[1].toLowerCase() === 'x';
    const rawText = m[2].trim();

    let dueDate: string | null = null;
    const isoMatch = rawText.match(/(?:@due\(|due:\s*|📅\s*)(\d{4}-\d{2}-\d{2})\)?/i);
    if (isoMatch) {
      dueDate = isoMatch[1];
    }

    const tags: string[] = [];
    const tagRe = /(?:^|\s)#([A-Za-z][A-Za-z0-9_/-]*)/g;
    let tm: RegExpExecArray | null;
    while ((tm = tagRe.exec(rawText)) !== null) {
      tags.push(tm[1]);
    }

    const cleanText = rawText
      .replace(/(?:@due\(\d{4}-\d{2}-\d{2}\)|due:\s*\d{4}-\d{2}-\d{2}|📅\s*\d{4}-\d{2}-\d{2})/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    tasks.push({
      id: `${note.id}:${idx}`,
      noteId: note.id,
      notePath: note.path,
      noteTitle: note.title,
      lineIndex: idx,
      rawLine: line,
      text: cleanText,
      completed,
      dueDate,
      tags,
    });
  });

  return tasks;
}

export function countWords(content: string): number {
  const { body } = parseFrontmatter(content);
  const clean = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()|]/g, ' ')
    .trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function getReadingTimeMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 220));
}

export function getFolderFromPath(path: string): string {
  const parts = path.split('/');
  if (parts.length <= 1) return '';
  return parts.slice(0, -1).join('/');
}

export function getFileNameFromPath(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1].replace(/\.md$/i, '');
}

export async function computeContentHash(content: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for non-secure contexts
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    hash = (hash << 5) - hash + content.charCodeAt(i);
    hash |= 0;
  }
  return `h${Math.abs(hash).toString(16).padStart(8, '0')}`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatShortDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}
