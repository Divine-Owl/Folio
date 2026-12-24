export type CodeTokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'key'
  | 'bool';

export interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
  'import', 'export', 'from', 'default', 'async', 'await', 'interface', 'type',
  'class', 'extends', 'new', 'try', 'catch', 'finally', 'throw', 'switch', 'case',
  'def', 'elif', 'lambda', 'with', 'as', 'in', 'not', 'and', 'or', 'pass',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'UPDATE', 'DELETE', 'JOIN', 'ORDER', 'BY',
  'select', 'from', 'where', 'insert', 'into', 'update', 'delete', 'join', 'order', 'by',
]);

const BOOLS = new Set(['true', 'false', 'null', 'undefined', 'None', 'True', 'False']);

/**
 * Lightweight, safe tokenizer for syntax highlighting fenced code blocks
 * in JetBrains Mono without raw HTML injection.
 */
export function tokenizeCodeLine(line: string, lang: string): CodeToken[] {
  const lowerLang = lang.toLowerCase();
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    // Line comments (// or # for yaml/python/bash)
    if (
      (line[i] === '/' && line[i + 1] === '/') ||
      (line[i] === '#' && ['yaml', 'yml', 'python', 'py', 'bash', 'sh', 'toml'].includes(lowerLang))
    ) {
      tokens.push({ text: line.slice(i), kind: 'comment' });
      break;
    }

    // Quoted strings
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      const str = line.slice(i, j);
      // Detect JSON object keys ("key":)
      const after = line.slice(j).trimStart();
      const isJsonKey =
        quote === '"' &&
        after.startsWith(':') &&
        ['json', 'jsonc', 'js', 'ts', 'tsx', 'jsx'].includes(lowerLang);
      tokens.push({ text: str, kind: isJsonKey ? 'key' : 'string' });
      i = j;
      continue;
    }

    // YAML key at start of line
    if (['yaml', 'yml'].includes(lowerLang)) {
      const rest = line.slice(i);
      const yamlKey = rest.match(/^([A-Za-z0-9_.-]+)(?=\s*:)/);
      if (yamlKey && line.slice(0, i).trim() === '') {
        tokens.push({ text: yamlKey[1], kind: 'key' });
        i += yamlKey[1].length;
        continue;
      }
    }

    // Numbers
    if (/\d/.test(line[i]) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      const m = line.slice(i).match(/^\d+(?:\.\d+)?/);
      if (m) {
        tokens.push({ text: m[0], kind: 'number' });
        i += m[0].length;
        continue;
      }
    }

    // Identifiers / keywords / booleans
    if (/[A-Za-z_$]/.test(line[i])) {
      const m = line.slice(i).match(/^[A-Za-z0-9_$-]+/);
      if (m) {
        const word = m[0];
        const kind: CodeTokenKind = BOOLS.has(word)
          ? 'bool'
          : KEYWORDS.has(word)
          ? 'keyword'
          : 'plain';
        tokens.push({ text: word, kind });
        i += word.length;
        continue;
      }
    }

    // Plain character run
    let j = i + 1;
    while (
      j < line.length &&
      !/["'`#\dA-Za-z_$]/.test(line[j]) &&
      !(line[j] === '/' && line[j + 1] === '/')
    ) {
      j++;
    }
    tokens.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return tokens;
}

export function tokenClassName(kind: CodeTokenKind): string {
  switch (kind) {
    case 'comment':
      return 'code-tok-comment';
    case 'string':
      return 'code-tok-string';
    case 'keyword':
      return 'code-tok-keyword';
    case 'number':
      return 'code-tok-number';
    case 'key':
      return 'code-tok-key';
    case 'bool':
      return 'code-tok-bool';
    default:
      return '';
  }
}
