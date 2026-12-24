import MiniSearch from 'minisearch';
import { extractTasksFromNote } from './parser';
import { FrontmatterMap, NoteRecord } from './types';

export interface SearchFilterChip {
  id: string;
  raw: string;
  label: string;
  kind: 'tag' | 'path' | 'file' | 'prop' | 'task' | 'phrase' | 'exclude';
}

export interface ParsedSearchQuery {
  raw: string;
  tags: string[];
  paths: string[];
  files: string[];
  props: Array<{ key: string; value: string }>;
  taskFilter: 'open' | 'done' | null;
  exactPhrases: string[];
  excludes: string[];
  terms: string[];
  chips: SearchFilterChip[];
}

export interface SearchMatchSnippet {
  lineIndex: number;
  text: string;
}

export interface SearchResultItem {
  note: NoteRecord;
  score: number;
  matches: number;
  snippets: SearchMatchSnippet[];
  firstLineIndex: number;
}

export interface SearchExecutionResult {
  parsed: ParsedSearchQuery;
  items: SearchResultItem[];
  totalMatches: number;
  highlightTerms: string[];
  regexError: string | null;
}

export interface SearchOptions {
  matchCase?: boolean;
  useRegex?: boolean;
  extraTag?: string | null;
  extraPath?: string | null;
}

interface IndexedNoteDoc {
  id: string;
  title: string;
  content: string;
  tagsText: string;
  path: string;
  frontmatterText: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripQuotes(str: string): string {
  if (
    (str.startsWith('"') && str.endsWith('"')) ||
    (str.startsWith("'") && str.endsWith("'"))
  ) {
    return str.slice(1, -1);
  }
  return str;
}

export function serializeFrontmatterForIndex(fm: FrontmatterMap): string {
  return Object.entries(fm)
    .map(([k, v]) => {
      const val = Array.isArray(v) ? v.join(' ') : String(v);
      return `${k}:${val} ${k}=${val}`;
    })
    .join(' ');
}

/**
 * Tokenizes and parses search operators:
 * - tag:#work / tag:work
 * - path:"Projects/" / path:Projects/
 * - file:"Launch" / file:Launch
 * - prop:status=Active / prop:status="In Progress"
 * - task:open / task:done
 * - "exact phrase"
 * - -exclude / -"excluded phrase"
 */
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const parsed: ParsedSearchQuery = {
    raw: rawQuery,
    tags: [],
    paths: [],
    files: [],
    props: [],
    taskFilter: null,
    exactPhrases: [],
    excludes: [],
    terms: [],
    chips: [],
  };

  if (!rawQuery.trim()) return parsed;

  // Match operator:"quoted value", operator:key="quoted", -"quoted", "quoted", or plain token
  const tokenRe =
    /(?:-?"[^"]+"|(?:tag|path|file|task):(?:"[^"]+"|[^\s]+)|prop:[A-Za-z0-9_-]+=(?:"[^"]+"|[^\s]+)|[^\s]+)/gi;
  const tokens = rawQuery.match(tokenRe) ?? [];

  tokens.forEach((tok, idx) => {
    const tagMatch = tok.match(/^tag:(.+)$/i);
    if (tagMatch) {
      const val = stripQuotes(tagMatch[1]).replace(/^#/, '').trim();
      if (val) {
        parsed.tags.push(val);
        parsed.chips.push({
          id: `tag-${idx}-${val}`,
          raw: tok,
          label: `tag:#${val}`,
          kind: 'tag',
        });
      }
      return;
    }

    const pathMatch = tok.match(/^path:(.+)$/i);
    if (pathMatch) {
      const val = stripQuotes(pathMatch[1]).trim();
      if (val) {
        parsed.paths.push(val);
        parsed.chips.push({
          id: `path-${idx}-${val}`,
          raw: tok,
          label: `path:${val}`,
          kind: 'path',
        });
      }
      return;
    }

    const fileMatch = tok.match(/^file:(.+)$/i);
    if (fileMatch) {
      const val = stripQuotes(fileMatch[1]).trim();
      if (val) {
        parsed.files.push(val);
        parsed.chips.push({
          id: `file-${idx}-${val}`,
          raw: tok,
          label: `file:${val}`,
          kind: 'file',
        });
      }
      return;
    }

    const propMatch = tok.match(/^prop:([A-Za-z0-9_-]+)=(.+)$/i);
    if (propMatch) {
      const key = propMatch[1].trim();
      const value = stripQuotes(propMatch[2]).trim();
      if (key && value) {
        parsed.props.push({ key, value });
        parsed.chips.push({
          id: `prop-${idx}-${key}-${value}`,
          raw: tok,
          label: `prop:${key}=${value}`,
          kind: 'prop',
        });
      }
      return;
    }

    const taskMatch = tok.match(/^task:(open|done)$/i);
    if (taskMatch) {
      const val = taskMatch[1].toLowerCase() as 'open' | 'done';
      parsed.taskFilter = val;
      parsed.chips.push({
        id: `task-${idx}-${val}`,
        raw: tok,
        label: `task:${val}`,
        kind: 'task',
      });
      return;
    }

    if (tok.startsWith('-') && tok.length > 1) {
      const val = stripQuotes(tok.slice(1)).trim();
      if (val) {
        parsed.excludes.push(val);
        parsed.chips.push({
          id: `excl-${idx}-${val}`,
          raw: tok,
          label: `-${val}`,
          kind: 'exclude',
        });
      }
      return;
    }

    if (tok.startsWith('"') && tok.endsWith('"') && tok.length > 2) {
      const phrase = tok.slice(1, -1).trim();
      if (phrase) {
        parsed.exactPhrases.push(phrase);
        parsed.chips.push({
          id: `phrase-${idx}-${phrase}`,
          raw: tok,
          label: `"${phrase}"`,
          kind: 'phrase',
        });
      }
      return;
    }

    parsed.terms.push(tok);
  });

  return parsed;
}

export function removeChipFromQuery(rawQuery: string, chipRaw: string): string {
  const escaped = escapeRegExp(chipRaw);
  return rawQuery
    .replace(new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`), ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function matchesNoteOperators(
  note: NoteRecord,
  parsed: ParsedSearchQuery,
  options: SearchOptions
): boolean {
  const matchCase = !!options.matchCase;
  const norm = (s: string) => (matchCase ? s : s.toLowerCase());

  const requiredTags = [...parsed.tags];
  if (options.extraTag) requiredTags.push(options.extraTag);

  for (const tag of requiredTags) {
    const tLow = tag.toLowerCase();
    const ok = note.tags.some(
      (nt) => nt.toLowerCase() === tLow || nt.toLowerCase().startsWith(`${tLow}/`)
    );
    if (!ok) return false;
  }

  const requiredPaths = [...parsed.paths];
  if (options.extraPath) requiredPaths.push(options.extraPath);

  for (const p of requiredPaths) {
    const pLow = p.toLowerCase();
    if (!note.path.toLowerCase().includes(pLow)) return false;
  }

  for (const f of parsed.files) {
    const fLow = f.toLowerCase();
    if (!note.title.toLowerCase().includes(fLow) && !note.path.toLowerCase().includes(fLow)) {
      return false;
    }
  }

  for (const prop of parsed.props) {
    const targetKey = Object.keys(note.frontmatter).find(
      (k) => k.toLowerCase() === prop.key.toLowerCase()
    );
    if (!targetKey) return false;
    const rawVal = note.frontmatter[targetKey];
    const targetVal = prop.value.toLowerCase();
    if (Array.isArray(rawVal)) {
      if (!rawVal.some((v) => String(v).toLowerCase() === targetVal)) return false;
    } else if (String(rawVal).toLowerCase() !== targetVal) {
      return false;
    }
  }

  if (parsed.taskFilter) {
    const tasks = extractTasksFromNote(note);
    if (parsed.taskFilter === 'open' && !tasks.some((t) => !t.completed)) {
      return false;
    }
    if (parsed.taskFilter === 'done' && !tasks.some((t) => t.completed)) {
      return false;
    }
  }

  const fullText = norm(`${note.title}\n${note.path}\n${note.content}`);

  for (const phrase of parsed.exactPhrases) {
    if (!fullText.includes(norm(phrase))) return false;
  }

  for (const excl of parsed.excludes) {
    if (fullText.includes(norm(excl))) return false;
  }

  return true;
}

function buildSnippets(
  note: NoteRecord,
  matchers: RegExp[],
  maxSnippets = 3
): { snippets: SearchMatchSnippet[]; matches: number; firstLineIndex: number } {
  const lines = note.content.split(/\r?\n/);
  const snippets: SearchMatchSnippet[] = [];
  let matches = 0;
  let firstLineIndex = 0;

  if (matchers.length === 0) {
    const bodyClean = note.content.replace(/^---[\s\S]*?---/, '').trim();
    const preview = bodyClean.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
    return {
      snippets: preview ? [{ lineIndex: 0, text: preview.slice(0, 120) }] : [],
      matches: 0,
      firstLineIndex: 0,
    };
  }

  // Also count title matches
  for (const re of matchers) {
    re.lastIndex = 0;
    const titleHits = note.title.match(re);
    if (titleHits) matches += titleHits.length;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let lineHits = 0;
    let firstPos = -1;
    for (const re of matchers) {
      re.lastIndex = 0;
      const m = line.match(re);
      if (m && m.length > 0) {
        lineHits += m.length;
        re.lastIndex = 0;
        const pos = line.search(re);
        if (pos !== -1 && (firstPos === -1 || pos < firstPos)) {
          firstPos = pos;
        }
      }
    }
    if (lineHits > 0) {
      if (snippets.length === 0) firstLineIndex = i;
      matches += lineHits;
      if (snippets.length < maxSnippets) {
        const start = Math.max(0, firstPos - 28);
        const end = Math.min(line.length, firstPos + 92);
        const prefix = start > 0 ? '…' : '';
        const suffix = end < line.length ? '…' : '';
        snippets.push({
          lineIndex: i,
          text: `${prefix}${line.slice(start, end).trim()}${suffix}`,
        });
      }
    }
  }

  if (snippets.length === 0) {
    const bodyClean = note.content.replace(/^---[\s\S]*?---/, '').trim();
    const preview = bodyClean.split(/\r?\n/).find((l) => l.trim().length > 0) ?? note.path;
    snippets.push({ lineIndex: 0, text: preview.slice(0, 110) });
  }

  return { snippets, matches, firstLineIndex };
}

export class VaultSearchEngine {
  private miniSearch: MiniSearch<IndexedNoteDoc>;
  private notesById: Map<string, NoteRecord> = new Map();
  private indexedFingerprints: Map<string, string> = new Map();

  constructor() {
    this.miniSearch = new MiniSearch<IndexedNoteDoc>({
      fields: ['title', 'content', 'tagsText', 'path', 'frontmatterText'],
      storeFields: ['id'],
      searchOptions: {
        boost: { title: 3.5, tagsText: 2.2, path: 1.5, frontmatterText: 1.4 },
        prefix: true,
        fuzzy: 0.2,
      },
    });
  }

  syncNotes(notes: NoteRecord[]): void {
    const incomingIds = new Set<string>();

    for (const note of notes) {
      incomingIds.add(note.id);
      const fp = `${note.path}|${note.title}|${note.contentHash}|${note.tags.join(',')}`;
      const prevFp = this.indexedFingerprints.get(note.id);

      const doc: IndexedNoteDoc = {
        id: note.id,
        title: note.title,
        content: note.content,
        tagsText: note.tags.join(' '),
        path: note.path,
        frontmatterText: serializeFrontmatterForIndex(note.frontmatter),
      };

      if (!prevFp) {
        this.miniSearch.add(doc);
        this.indexedFingerprints.set(note.id, fp);
      } else if (prevFp !== fp) {
        this.miniSearch.replace(doc);
        this.indexedFingerprints.set(note.id, fp);
      }
      this.notesById.set(note.id, note);
    }

    for (const oldId of Array.from(this.indexedFingerprints.keys())) {
      if (!incomingIds.has(oldId)) {
        this.miniSearch.discard(oldId);
        this.indexedFingerprints.delete(oldId);
        this.notesById.delete(oldId);
      }
    }
  }

  search(rawQuery: string, options: SearchOptions = {}): SearchExecutionResult {
    const parsed = parseSearchQuery(rawQuery);
    const allNotes = Array.from(this.notesById.values());

    // Regex mode operates directly on rawQuery (or parsed terms if operators are combined)
    if (options.useRegex && rawQuery.trim()) {
      const flags = options.matchCase ? 'g' : 'gi';
      let regex: RegExp;
      try {
        regex = new RegExp(rawQuery.trim(), flags);
      } catch (err) {
        return {
          parsed,
          items: [],
          totalMatches: 0,
          highlightTerms: [],
          regexError: err instanceof Error ? err.message : 'Invalid regular expression',
        };
      }

      const items: SearchResultItem[] = [];
      let totalMatches = 0;
      for (const note of allNotes) {
        if (
          options.extraTag &&
          !note.tags.some(
            (t) =>
              t.toLowerCase() === options.extraTag!.toLowerCase() ||
              t.toLowerCase().startsWith(`${options.extraTag!.toLowerCase()}/`)
          )
        ) {
          continue;
        }
        if (
          options.extraPath &&
          !note.path.toLowerCase().includes(options.extraPath.toLowerCase())
        ) {
          continue;
        }
        const { snippets, matches, firstLineIndex } = buildSnippets(note, [regex]);
        if (matches > 0) {
          totalMatches += matches;
          items.push({ note, score: matches, matches, snippets, firstLineIndex });
        }
      }
      items.sort((a, b) => b.matches - a.matches);
      return {
        parsed,
        items,
        totalMatches,
        highlightTerms: [rawQuery.trim()],
        regexError: null,
      };
    }

    // Filter notes by operators first
    const eligible = allNotes.filter((note) => matchesNoteOperators(note, parsed, options));
    const eligibleIds = new Set(eligible.map((n) => n.id));

    const freeText = parsed.terms.join(' ').trim();
    const highlightTerms = [...parsed.exactPhrases, ...parsed.terms].filter(Boolean);
    const flags = options.matchCase ? 'g' : 'gi';
    const matchers = highlightTerms.map((t) => new RegExp(escapeRegExp(t), flags));

    const hasAnyQuery =
      freeText.length > 0 ||
      parsed.exactPhrases.length > 0 ||
      parsed.chips.length > 0 ||
      Boolean(options.extraTag) ||
      Boolean(options.extraPath);

    if (!hasAnyQuery) {
      const sorted = [...eligible].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
      return {
        parsed,
        items: sorted.map((note) => {
          const { snippets, firstLineIndex } = buildSnippets(note, []);
          return { note, score: 0, matches: 0, snippets, firstLineIndex };
        }),
        totalMatches: 0,
        highlightTerms: [],
        regexError: null,
      };
    }

    // Score via MiniSearch when free-text terms exist
    const scoreMap = new Map<string, number>();
    let candidateNotes: NoteRecord[] = eligible;

    if (freeText) {
      const msResults = this.miniSearch.search(freeText, {
        combineWith: 'AND',
        prefix: true,
        fuzzy: options.matchCase ? false : 0.2,
      });

      const matchedIds = new Set<string>();
      for (const hit of msResults) {
        if (eligibleIds.has(hit.id)) {
          matchedIds.add(hit.id);
          scoreMap.set(hit.id, hit.score);
        }
      }

      // Also include direct substring matches (for symbols, partial identifiers, or case-sensitive exact hits)
      const norm = (s: string) => (options.matchCase ? s : s.toLowerCase());
      for (const note of eligible) {
        const hay = norm(`${note.title}\n${note.path}\n${note.content}\n${serializeFrontmatterForIndex(note.frontmatter)}`);
        const allTermsPresent = parsed.terms.every((t) => hay.includes(norm(t)));
        if (allTermsPresent && !matchedIds.has(note.id)) {
          matchedIds.add(note.id);
          scoreMap.set(note.id, 1);
        } else if (options.matchCase && matchedIds.has(note.id) && !allTermsPresent) {
          matchedIds.delete(note.id);
        }
      }

      candidateNotes = eligible.filter((n) => matchedIds.has(n.id));
    }

    let totalMatches = 0;
    const items: SearchResultItem[] = candidateNotes.map((note) => {
      const { snippets, matches, firstLineIndex } = buildSnippets(note, matchers);
      const effectiveMatches = matches > 0 ? matches : 1;
      totalMatches += effectiveMatches;
      return {
        note,
        score: (scoreMap.get(note.id) ?? 1) + effectiveMatches * 0.25,
        matches: effectiveMatches,
        snippets,
        firstLineIndex,
      };
    });

    items.sort((a, b) => b.score - a.score || b.note.updatedAt - a.note.updatedAt);

    return {
      parsed,
      items,
      totalMatches,
      highlightTerms,
      regexError: null,
    };
  }
}
