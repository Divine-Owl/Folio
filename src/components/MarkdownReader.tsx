import React, { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { parseFrontmatter } from '../core/parser';
import { AttachmentRecord, NoteRecord, ThemeMode } from '../core/types';
import {
  CalloutCard,
  CodeBlockCard,
  KatexMath,
  MermaidDiagram,
  NoteEmbedCard,
  normalizeCalloutKind,
} from './RichBlocks';

interface MarkdownReaderProps {
  content: string;
  notes: NoteRecord[];
  attachments: AttachmentRecord[];
  theme: ThemeMode;
  highlightTerm?: string;
  scrollTrigger?: number;
  onClickWikiLink: (target: string) => void;
  onClickTag: (tag: string) => void;
  onToggleTaskLine: (absoluteLineIndex: number) => void;
}

export const MarkdownReader: React.FC<MarkdownReaderProps> = ({
  content,
  notes,
  attachments,
  theme,
  highlightTerm,
  scrollTrigger,
  onClickWikiLink,
  onClickTag,
  onToggleTaskLine,
}) => {
  const articleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!highlightTerm || !articleRef.current) return;
    const mark = articleRef.current.querySelector('mark[data-search-hit="true"]');
    if (mark) {
      mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightTerm, scrollTrigger, content]);

  const { body } = parseFrontmatter(content);
  const fullLines = content.split(/\r?\n/);
  const bodyOffset = fullLines.length - body.split(/\r?\n/).length;
  const lines = body.split(/\r?\n/);

  const renderInline = (text: string, keyPrefix: string): React.ReactNode[] => {
    // Parse inline embeds (![[...]]), wiki-links, inline code, math ($...$), bold, italic, strikethrough, #tags
    const tokenRe =
      /(!\[\[[^\]]+\]\]|\[\[[^\]]+\]\]|`[^`]+`|\$(?!\$)(?:\\.|[^$\n])+\$|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*|(?:^|(?<=[\s(]))#[A-Za-z][A-Za-z0-9_/-]*)/g;
    const parts = text.split(tokenRe);
    return parts.map((part, i) => {
      if (!part) return null;
      const key = `${keyPrefix}-${i}`;

      if (part.startsWith('![[') && part.endsWith(']]')) {
        const inner = part.slice(3, -2);
        const target = inner.split('|')[0].trim();
        const att = attachments.find(
          (a) =>
            a.name.toLowerCase() === target.toLowerCase() ||
            a.path.toLowerCase() === target.toLowerCase() ||
            a.path.toLowerCase() === `attachments/${target.toLowerCase()}`
        );
        if (att) {
          return (
            <img
              key={key}
              src={att.dataUrl}
              alt={att.name}
              className="inline-block max-h-[240px] rounded-[12px] my-1 align-middle border border-black/[0.05] dark:border-white/[0.08]"
            />
          );
        }
        return (
          <NoteEmbedCard
            key={key}
            target={target}
            notes={notes}
            attachments={attachments}
            onOpenNote={onClickWikiLink}
          />
        );
      }

      if (part.startsWith('[[') && part.endsWith(']]')) {
        const inner = part.slice(2, -2);
        const [rawTarget, alias] = inner.split('|');
        const target = rawTarget.split('#')[0].trim();
        return (
          <button
            key={key}
            type="button"
            onClick={() => onClickWikiLink(target)}
            className="inline rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2 py-0.5 text-[#18181A] dark:text-[#F2F2F4] font-medium hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors"
          >
            {alias ?? inner}
          </button>
        );
      }

      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={key}
            className="font-mono text-[13px] rounded-md bg-[#F6F5F3] dark:bg-[#1E2025] px-1.5 py-0.5 text-[#18181A] dark:text-[#F2F2F4]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }

      if (part.startsWith('$') && part.endsWith('$') && part.length > 2 && !part.startsWith('$$')) {
        return <KatexMath key={key} expression={part.slice(1, -1)} displayMode={false} />;
      }

      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={key} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        );
      }

      if (part.startsWith('~~') && part.endsWith('~~')) {
        return (
          <del key={key} className="opacity-65">
            {part.slice(2, -2)}
          </del>
        );
      }

      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={key}>{part.slice(1, -1)}</em>;
      }

      if (part.startsWith('#') && /^#[A-Za-z][A-Za-z0-9_/-]*$/.test(part)) {
        const tag = part.slice(1);
        return (
          <button
            key={key}
            type="button"
            onClick={() => onClickTag(tag)}
            className="inline rounded-full bg-[#D8E2D8]/65 dark:bg-[#003914] text-[#006E2C] dark:text-[#5DDF7A] px-2 py-0.5 text-[12.5px] font-medium hover:opacity-80"
          >
            {part}
          </button>
        );
      }

      if (highlightTerm && highlightTerm.trim()) {
        const escaped = highlightTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(${escaped})`, 'gi');
        const chunks = part.split(re);
        if (chunks.length > 1) {
          return (
            <React.Fragment key={key}>
              {chunks.map((ch, idx) =>
                idx % 2 === 1 ? (
                  <mark
                    key={`${key}-h-${idx}`}
                    data-search-hit="true"
                    className="rounded bg-volt text-on-volt px-0.5 font-medium"
                  >
                    {ch}
                  </mark>
                ) : (
                  <React.Fragment key={`${key}-t-${idx}`}>{ch}</React.Fragment>
                )
              )}
            </React.Fragment>
          );
        }
      }

      return <React.Fragment key={key}>{part}</React.Fragment>;
    });
  };

  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Display Math Block ($$...$$)
    if (trimmed.startsWith('$$')) {
      const startIdx = i;
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        blocks.push(
          <KatexMath key={`math-${startIdx}`} expression={trimmed.slice(2, -2)} displayMode />
        );
        i++;
        continue;
      }
      const mathLines: string[] = [];
      const firstAfter = trimmed.slice(2).trim();
      if (firstAfter) mathLines.push(firstAfter);
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        const lastBefore = lines[i].trim().slice(0, -2).trim();
        if (lastBefore) mathLines.push(lastBefore);
        i++;
      }
      blocks.push(
        <KatexMath key={`math-${startIdx}`} expression={mathLines.join('\n')} displayMode />
      );
      continue;
    }

    // Fenced code block (including ```mermaid)
    if (trimmed.startsWith('```')) {
      const startIdx = i;
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // closing fence
      const codeText = codeLines.join('\n');
      if (lang.toLowerCase() === 'mermaid') {
        blocks.push(<MermaidDiagram key={`mermaid-${startIdx}`} code={codeText} theme={theme} />);
      } else {
        blocks.push(<CodeBlockCard key={`code-${startIdx}`} code={codeText} language={lang} />);
      }
      continue;
    }

    // Embed / Transclusion (![[Target]])
    const embedMatch = trimmed.match(/^!\[\[([^\]]+)\]\]$/);
    if (embedMatch) {
      const target = embedMatch[1].split('|')[0].trim();
      blocks.push(
        <NoteEmbedCard
          key={`embed-${i}`}
          target={target}
          notes={notes}
          attachments={attachments}
          onOpenNote={onClickWikiLink}
        />
      );
      i++;
      continue;
    }

    // Callout block (> [!note|tip|warning|danger|info][+|-] Optional Title)
    const calloutMatch = trimmed.match(/^>\s*\[!([A-Za-z]+)\]([+-])?(?:\s+(.*))?$/);
    if (calloutMatch) {
      const startIdx = i;
      const kind = normalizeCalloutKind(calloutMatch[1]);
      const foldState = (calloutMatch[2] as '+' | '-' | undefined) ?? null;
      const customTitle = calloutMatch[3];
      const innerLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        innerLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <CalloutCard
          key={`callout-${startIdx}`}
          kind={kind}
          title={customTitle}
          foldState={foldState}
        >
          {innerLines.map((cl, ci) => (
            <p key={ci}>{renderInline(cl, `co-${startIdx}-${ci}`)}</p>
          ))}
        </CalloutCard>
      );
      continue;
    }

    // Markdown Table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\s*\|[\s:-]+\|/.test(lines[i + 1])) {
      const startIdx = i;
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${startIdx}`} className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-3.5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E2E4] dark:border-white/[0.08]">
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] pb-2 pr-4"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E2E4]/50 dark:divide-white/[0.06]">
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`text-[13.5px] py-2 pr-4 ${
                        ci === 0
                          ? 'text-[#18181A] dark:text-[#F2F2F4] font-medium'
                          : 'text-[#6C6C72] dark:text-[#9B9CA3]'
                      }`}
                    >
                      {renderInline(cell, `cell-${startIdx}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const hm = line.match(/^(#{1,4})\s+(.*)$/);
    if (hm) {
      const level = hm[1].length;
      const text = hm[2];
      const cls =
        level === 1
          ? 'text-[28px] leading-[1.22] tracking-[-0.7px] font-normal text-[#18181A] dark:text-[#F2F2F4] pt-2'
          : level === 2
          ? 'text-[20px] leading-[1.3] tracking-[-0.4px] font-medium text-[#18181A] dark:text-[#F2F2F4] pt-2'
          : 'text-[16px] leading-[1.35] font-medium text-[#18181A] dark:text-[#F2F2F4] pt-1';
      blocks.push(
        <div key={`h-${i}`} className={cls}>
          {renderInline(text, `h-${i}`)}
        </div>
      );
      i++;
      continue;
    }

    // Task checkboxes
    const tm = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (tm) {
      const checked = tm[1].toLowerCase() === 'x';
      const absLine = bodyOffset + i;
      const cleanLabel = tm[2].replace(/@due\((\d{4}-\d{2}-\d{2})\)/gi, '').trim();
      const due = tm[2].match(/@due\((\d{4}-\d{2}-\d{2})\)/i)?.[1];
      blocks.push(
        <label key={`task-${i}`} className="flex items-center gap-2.5 cursor-pointer py-0.5">
          <button
            type="button"
            onClick={() => onToggleTaskLine(absLine)}
            aria-label={checked ? 'Mark incomplete' : 'Mark complete'}
            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              checked
                ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                : 'border border-[#9A9AA1] dark:border-[#65666D] bg-white dark:bg-[#16171B]'
            }`}
          >
            {checked && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
          </button>
          <span
            className={`text-[15.5px] leading-[1.65] ${
              checked
                ? 'line-through text-[#6C6C72] dark:text-[#9B9CA3]'
                : 'text-[#18181A] dark:text-[#F2F2F4]'
            }`}
          >
            {renderInline(cleanLabel, `t-${i}`)}
          </span>
          {due && (
            <span className="text-[11.5px] rounded-full bg-[#F6F5F3] dark:bg-[#1E2025] px-2.5 py-0.5 text-[#6C6C72] dark:text-[#9B9CA3] shrink-0">
              {due}
            </span>
          )}
        </label>
      );
      i++;
      continue;
    }

    // Bullet item
    const bm = line.match(/^\s*[-*]\s+(.*)$/);
    if (bm) {
      blocks.push(
        <div
          key={`b-${i}`}
          className="flex items-start gap-2.5 text-[15.5px] leading-[1.7] text-[#18181A] dark:text-[#F2F2F4] pl-1"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-[#9A9AA1] mt-2.5 shrink-0" />
          <div>{renderInline(bm[1], `b-${i}`)}</div>
        </div>
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="rounded-[14px] bg-[#F6F5F3] dark:bg-[#1E2025] px-4 py-2.5 text-[15px] italic text-[#6C6C72] dark:text-[#9B9CA3]"
        >
          {renderInline(trimmed.replace(/^>\s?/, ''), `q-${i}`)}
        </blockquote>
      );
      i++;
      continue;
    }

    // Paragraph
    blocks.push(
      <p key={`p-${i}`} className="text-[15.5px] leading-[1.72] text-[#18181A] dark:text-[#F2F2F4]">
        {renderInline(line, `p-${i}`)}
      </p>
    );
    i++;
  }

  return (
    <article ref={articleRef} className="flex flex-col gap-3">
      {blocks}
    </article>
  );
};
