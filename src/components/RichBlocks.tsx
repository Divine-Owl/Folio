import React, { useEffect, useId, useRef, useState } from 'react';
import katex from 'katex';
import mermaid from 'mermaid';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Image as ImageIcon,
  Info,
  Lightbulb,
  OctagonAlert,
} from 'lucide-react';
import { tokenClassName, tokenizeCodeLine } from '../core/codeHighlight';
import { getFolderFromPath, parseFrontmatter } from '../core/parser';
import { AttachmentRecord, NoteRecord, ThemeMode } from '../core/types';

export type CalloutKind = 'note' | 'tip' | 'warning' | 'danger' | 'info';

export function normalizeCalloutKind(raw: string): CalloutKind {
  const k = raw.trim().toLowerCase();
  if (k === 'tip' || k === 'hint') return 'tip';
  if (k === 'warning' || k === 'caution' || k === 'warn') return 'warning';
  if (k === 'danger' || k === 'error' || k === 'bug') return 'danger';
  if (k === 'info' || k === 'abstract') return 'info';
  return 'note';
}

export function getCalloutTheme(kind: CalloutKind): {
  bg: string;
  accent: string;
  titleColor: string;
  bodyColor: string;
  label: string;
} {
  switch (kind) {
    case 'tip':
      return {
        bg: 'bg-[#D8E2D8]/65 dark:bg-[#003914]/50 border border-[#2FB858]/20',
        accent: 'text-[#005320] dark:text-[#5DDF7A]',
        titleColor: 'text-[#003914] dark:text-[#C6FFC7]',
        bodyColor: 'text-[#003914]/90 dark:text-[#C6FFC7]/90',
        label: 'Tip',
      };
    case 'warning':
      return {
        bg: 'bg-[#FFAC52]/20 dark:bg-[#783200]/35 border border-[#FF7614]/22',
        accent: 'text-[#9D4400] dark:text-[#FFAC52]',
        titleColor: 'text-[#783200] dark:text-[#FFB690]',
        bodyColor: 'text-[#783200]/90 dark:text-[#FFB690]/90',
        label: 'Warning',
      };
    case 'danger':
      return {
        bg: 'bg-[#FFC2D6]/45 dark:bg-[#90003D]/35 border border-[#FF2E78]/24',
        accent: 'text-[#90003D] dark:text-[#FF70A2]',
        titleColor: 'text-[#90003D] dark:text-[#FFC2D6]',
        bodyColor: 'text-[#90003D]/90 dark:text-[#FFC2D6]/90',
        label: 'Danger',
      };
    case 'info':
      return {
        bg: 'bg-[#C7D4DF]/45 dark:bg-[#1E2733]/75 border border-[#6C6C72]/15',
        accent: 'text-[#18181A] dark:text-[#C7D4DF]',
        titleColor: 'text-[#18181A] dark:text-[#F2F2F4]',
        bodyColor: 'text-[#18181A]/85 dark:text-[#F2F2F4]/85',
        label: 'Info',
      };
    case 'note':
    default:
      return {
        bg: 'bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.06] dark:border-white/[0.08]',
        accent: 'text-[#6C6C72] dark:text-[#9B9CA3]',
        titleColor: 'text-[#18181A] dark:text-[#F2F2F4]',
        bodyColor: 'text-[#18181A]/85 dark:text-[#F2F2F4]/85',
        label: 'Note',
      };
  }
}

export const CalloutCard: React.FC<{
  kind: CalloutKind;
  title?: string;
  foldState?: '+' | '-' | null;
  children: React.ReactNode;
}> = ({ kind, title, foldState = null, children }) => {
  const [open, setOpen] = useState(foldState !== '-');
  const style = getCalloutTheme(kind);
  const collapsible = foldState === '+' || foldState === '-';

  const Icon =
    kind === 'tip'
      ? Lightbulb
      : kind === 'warning'
      ? AlertTriangle
      : kind === 'danger'
      ? OctagonAlert
      : kind === 'info'
      ? Info
      : FileText;

  return (
    <div className={`rounded-[18px] px-4 py-3.5 transition-colors ${style.bg}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${style.accent}`} strokeWidth={1.6} />
          <span className={`text-[13.5px] font-semibold tracking-[-0.01em] truncate ${style.titleColor}`}>
            {title?.trim() || style.label}
          </span>
        </div>
        {collapsible && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? 'Collapse callout' : 'Expand callout'}
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors ${style.accent}`}
          >
            {open ? (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>
      {(!collapsible || open) && (
        <div className={`mt-2 text-[14.5px] leading-[1.65] space-y-1.5 ${style.bodyColor}`}>
          {children}
        </div>
      )}
    </div>
  );
};

export const CodeBlockCard: React.FC<{
  code: string;
  language?: string;
}> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);
  const lang = (language || 'text').trim();
  const lines = code.split('\n');

  return (
    <div className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.04] dark:border-white/[0.06] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-black/[0.05] dark:border-white/[0.06]">
        <span className="inline-flex items-center rounded-full bg-white dark:bg-[#16171B] px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#6C6C72] dark:text-[#9B9CA3]">
          {lang || 'text'}
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16171B] px-3 py-1 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032] transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-vitality" strokeWidth={2.2} />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" strokeWidth={1.5} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="p-4 overflow-x-auto">
        <pre className="font-mono text-[13px] leading-[1.65] text-[#18181A] dark:text-[#F2F2F4] m-0">
          {lines.map((line, li) => (
            <div key={li} className="min-h-[1.65em]">
              {tokenizeCodeLine(line, lang).map((tok, ti) => (
                <span key={ti} className={tokenClassName(tok.kind)}>
                  {tok.text}
                </span>
              ))}
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
};

let mermaidRenderCounter = 0;

/**
 * Safely parses and mounts sanitized Mermaid SVG into a container element.
 */
export async function renderMermaidIntoElement(
  container: HTMLElement,
  code: string,
  theme: ThemeMode
): Promise<string | null> {
  try {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: theme === 'dark' ? 'dark' : 'neutral',
      fontFamily: 'Inter, system-ui, sans-serif',
      flowchart: { curve: 'basis', padding: 14 },
    });

    const id = `lumina-mermaid-${++mermaidRenderCounter}-${Date.now().toString(36)}`;
    // Validate first so mermaid doesn't inject stray error elements into document.body
    await mermaid.parse(code);
    const { svg } = await mermaid.render(id, code);

    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) {
      return 'Unable to render Mermaid SVG output.';
    }

    // Defensive strip of script nodes and inline event handlers
    svgEl.querySelectorAll('script').forEach((el) => el.remove());
    svgEl.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (attr.name.toLowerCase().startsWith('on')) {
          el.removeAttribute(attr.name);
        }
      }
    });
    const vbParts = (svgEl.getAttribute('viewBox') || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    svgEl.removeAttribute('height');
    if (vbParts.length === 4 && Number.isFinite(vbParts[2]) && vbParts[2] > 0) {
      const naturalWidth = Math.round(vbParts[2]);
      svgEl.setAttribute('width', String(naturalWidth));
      svgEl.style.width = `${naturalWidth}px`;
    } else {
      svgEl.style.width = '100%';
    }
    svgEl.style.maxWidth = '100%';
    svgEl.style.height = 'auto';
    svgEl.style.display = 'block';
    svgEl.style.margin = '0 auto';

    container.replaceChildren(document.importNode(svgEl, true));
    return null;
  } catch (err) {
    // Clean up any temporary mermaid error node appended to body
    document.querySelectorAll('[id^="d"][id*="lumina-mermaid"]').forEach((el) => el.remove());
    return err instanceof Error ? err.message : 'Invalid Mermaid diagram syntax';
  }
}

export const MermaidDiagram: React.FC<{
  code: string;
  theme: ThemeMode;
}> = ({ code, theme }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const uid = useId();

  useEffect(() => {
    let active = true;
    setError(null);
    const run = async () => {
      if (!hostRef.current) return;
      const errMsg = await renderMermaidIntoElement(hostRef.current, code.trim(), theme);
      if (active) setError(errMsg);
    };
    run();
    return () => {
      active = false;
    };
  }, [code, theme, uid]);

  return (
    <div className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.05] dark:border-white/[0.06] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-black/[0.05] dark:border-white/[0.06]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16171B] px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#006E2C] dark:text-[#5DDF7A]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-vitality" />
          mermaid
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
          className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16171B] px-3 py-1 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032]"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-vitality" strokeWidth={2.2} />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" strokeWidth={1.5} />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {error ? (
        <div className="p-4">
          <div className="rounded-[14px] bg-[#FFC2D6]/45 dark:bg-[#90003D]/35 border border-[#FF2E78]/25 p-3.5 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#90003D] dark:text-[#FF70A2] mt-0.5 shrink-0" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-[#90003D] dark:text-[#FFC2D6]">
                Mermaid syntax issue
              </div>
              <div className="text-[12px] text-[#90003D]/85 dark:text-[#FFC2D6]/85 font-mono mt-0.5 break-words">
                {error}
              </div>
            </div>
          </div>
          <pre className="mt-2.5 font-mono text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] overflow-x-auto">
            {code}
          </pre>
        </div>
      ) : (
        <div
          ref={hostRef}
          className="p-5 flex items-center justify-center overflow-x-auto min-h-[84px]"
        />
      )}
    </div>
  );
};

export const KatexMath: React.FC<{
  expression: string;
  displayMode?: boolean;
}> = ({ expression, displayMode = false }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    try {
      katex.render(expression.trim(), ref.current, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      ref.current.textContent = expression;
    }
  }, [expression, displayMode]);

  if (displayMode) {
    return (
      <div className="rounded-[16px] bg-[#F6F5F3]/80 dark:bg-[#1E2025]/80 border border-black/[0.04] dark:border-white/[0.06] px-4 py-3.5 overflow-x-auto text-center">
        <span ref={ref} className="katex-block-host inline-block text-[#18181A] dark:text-[#F2F2F4]" />
      </div>
    );
  }

  return (
    <span
      ref={ref}
      className="katex-inline-host inline-block align-baseline px-1 rounded bg-[#F6F5F3]/75 dark:bg-[#1E2025]/75 text-[#18181A] dark:text-[#F2F2F4]"
    />
  );
};

export function findAttachmentForTarget(
  target: string,
  attachments: AttachmentRecord[]
): AttachmentRecord | undefined {
  const clean = target.trim().replace(/^attachments\//i, '').toLowerCase();
  return attachments.find(
    (a) =>
      a.name.toLowerCase() === clean ||
      a.path.toLowerCase() === target.trim().toLowerCase()
  );
}

export function findNoteForTarget(
  target: string,
  notes: NoteRecord[]
): NoteRecord | undefined {
  const clean = target.split('#')[0].split('|')[0].trim().toLowerCase();
  return notes.find(
    (n) =>
      n.title.toLowerCase() === clean ||
      n.path.replace(/\.md$/i, '').toLowerCase() === clean
  );
}

export const NoteEmbedCard: React.FC<{
  target: string;
  notes: NoteRecord[];
  attachments: AttachmentRecord[];
  onOpenNote: (target: string) => void;
}> = ({ target, notes, attachments, onOpenNote }) => {
  const attachment = findAttachmentForTarget(target, attachments);
  if (attachment) {
    return (
      <figure className="rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.05] dark:border-white/[0.06] p-3 overflow-hidden">
        <img
          src={attachment.dataUrl}
          alt={attachment.name}
          className="max-h-[420px] w-auto max-w-full rounded-[12px] mx-auto block object-contain"
        />
        <figcaption className="mt-2 flex items-center justify-between px-1 text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]">
          <span className="inline-flex items-center gap-1.5 font-mono truncate">
            <ImageIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            {attachment.path}
          </span>
          <span>{Math.max(1, Math.round(attachment.size / 1024))} KB</span>
        </figcaption>
      </figure>
    );
  }

  const isImageLike = /\.(png|jpe?g|gif|webp|svg)$/i.test(target.trim());
  if (isImageLike) {
    return (
      <div className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-dashed border-[#9A9AA1]/40 px-4 py-3 flex items-center gap-2.5 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3]">
        <ImageIcon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span>Attachment not found locally: <code className="font-mono">{target}</code></span>
      </div>
    );
  }

  const note = findNoteForTarget(target, notes);
  if (!note) {
    return (
      <button
        type="button"
        onClick={() => onOpenNote(target)}
        className="w-full text-left rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-dashed border-[#9A9AA1]/45 px-4 py-3 flex items-center justify-between gap-2 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
      >
        <span>Embedded note &ldquo;{target}&rdquo; does not exist yet — click to create</span>
        <ArrowUpRight className="w-4 h-4 shrink-0" strokeWidth={1.5} />
      </button>
    );
  }

  const { body } = parseFrontmatter(note.content);
  const previewLines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('```') && !l.startsWith('$$') && !l.startsWith('![['))
    .slice(0, 4);

  return (
    <div className="rounded-[18px] bg-[#F6F5F3]/85 dark:bg-[#1E2025]/85 border border-black/[0.06] dark:border-white/[0.08] p-4">
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-black/[0.05] dark:border-white/[0.06]">
        <div className="min-w-0">
          <div className="text-[11px] uppercase tracking-[0.05em] text-[#9A9AA1] dark:text-[#65666D]">
            Transcluded · {getFolderFromPath(note.path) || 'Root'}
          </div>
          <div className="text-[14.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] truncate">
            {note.title}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenNote(note.title)}
          className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16171B] px-3 py-1 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032] shrink-0"
        >
          <span>Open</span>
          <ArrowUpRight className="w-3 h-3" strokeWidth={1.75} />
        </button>
      </div>
      <div className="space-y-1.5 text-[13.5px] leading-relaxed text-[#6C6C72] dark:text-[#9B9CA3]">
        {previewLines.map((pl, idx) => (
          <p key={idx} className="truncate">
            {pl.replace(/^#+\s*/, '').replace(/^[-*]\s+\[[ xX]\]\s*/, '• ')}
          </p>
        ))}
      </div>
    </div>
  );
};
