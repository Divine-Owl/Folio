import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Annotation, EditorState, Prec, RangeSetBuilder, StateField } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
  keymap,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import katex from 'katex';
import { FileText, Plus } from 'lucide-react';
import { tokenClassName, tokenizeCodeLine } from '../core/codeHighlight';
import { extractHeadings, getFolderFromPath, parseFrontmatter } from '../core/parser';
import { AttachmentRecord, EditorMode, NoteRecord, ThemeMode } from '../core/types';
import {
  CalloutKind,
  findAttachmentForTarget,
  findNoteForTarget,
  getCalloutTheme,
  normalizeCalloutKind,
  renderMermaidIntoElement,
} from './RichBlocks';

interface CodeMirrorEditorProps {
  value: string;
  mode: EditorMode;
  theme: ThemeMode;
  notes: NoteRecord[];
  attachments: AttachmentRecord[];
  highlightTerm?: string;
  scrollToLine?: number | null;
  scrollTrigger?: number;
  onChange: (value: string) => void;
  onClickWikiLink: (target: string) => void;
  onClickTag: (tag: string) => void;
  onUploadImage: (file: File) => Promise<AttachmentRecord | null>;
}

const externalSyncAnnotation = Annotation.define<boolean>();

class CheckboxWidget extends WidgetType {
  constructor(private checked: boolean, private pos: number) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.checked === this.checked && other.pos === this.pos;
  }
  toDOM(view: EditorView) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cm-checkbox-widget${this.checked ? ' checked' : ''}`;
    btn.setAttribute('aria-label', this.checked ? 'Uncheck task' : 'Check task');
    if (this.checked) {
      btn.textContent = '✓';
      btn.style.fontSize = '10px';
      btn.style.fontWeight = '700';
      btn.style.lineHeight = '1';
    }
    btn.onmousedown = (e) => {
      e.preventDefault();
      const from = this.pos;
      const to = this.pos + 3;
      const current = view.state.doc.sliceString(from, to);
      const next = current.toLowerCase() === '[x]' ? '[ ]' : '[x]';
      view.dispatch({ changes: { from, to, insert: next } });
    };
    return btn;
  }
  ignoreEvent() {
    return false;
  }
}

class InlineMathWidget extends WidgetType {
  constructor(private expr: string) {
    super();
  }
  eq(other: InlineMathWidget) {
    return other.expr === this.expr;
  }
  toDOM() {
    const span = document.createElement('span');
    span.className =
      'inline-block align-baseline px-1 rounded bg-[#F6F5F3]/80 dark:bg-[#1E2025]/80 cursor-text';
    try {
      katex.render(this.expr, span, {
        displayMode: false,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      span.textContent = `$${this.expr}$`;
    }
    return span;
  }
  ignoreEvent() {
    return false;
  }
}

class BlockMathWidget extends WidgetType {
  constructor(private expr: string, private blockStart: number) {
    super();
  }
  eq(other: BlockMathWidget) {
    return other.expr === this.expr && other.blockStart === this.blockStart;
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement('div');
    wrap.className =
      'cm-rich-widget-wrap rounded-[16px] bg-[#F6F5F3]/85 dark:bg-[#1E2025]/85 border border-black/[0.05] dark:border-white/[0.06] px-4 py-3.5 overflow-x-auto text-center cursor-pointer';
    const host = document.createElement('span');
    host.className = 'inline-block text-[#18181A] dark:text-[#F2F2F4]';
    try {
      katex.render(this.expr, host, {
        displayMode: true,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      host.textContent = this.expr;
    }
    wrap.appendChild(host);
    wrap.onmousedown = (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.blockStart } });
      view.focus();
    };
    return wrap;
  }
  ignoreEvent() {
    return true;
  }
}

class CalloutBlockWidget extends WidgetType {
  constructor(
    private kind: CalloutKind,
    private title: string,
    private foldState: '+' | '-' | null,
    private bodyLines: string[],
    private blockStart: number
  ) {
    super();
  }
  eq(other: CalloutBlockWidget) {
    return (
      other.kind === this.kind &&
      other.title === this.title &&
      other.foldState === this.foldState &&
      other.bodyLines.join('\n') === this.bodyLines.join('\n') &&
      other.blockStart === this.blockStart
    );
  }
  toDOM(view: EditorView) {
    const themeStyle = getCalloutTheme(this.kind);
    const collapsible = this.foldState === '+' || this.foldState === '-';
    let isOpen = this.foldState !== '-';

    const card = document.createElement('div');
    card.className = `cm-rich-widget-wrap rounded-[18px] px-4 py-3.5 ${themeStyle.bg} cursor-pointer`;

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2';

    const titleWrap = document.createElement('div');
    titleWrap.className = `flex items-center gap-2 text-[13.5px] font-semibold ${themeStyle.titleColor}`;

    const badge = document.createElement('span');
    badge.className = `inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-bold bg-white/70 dark:bg-black/25 ${themeStyle.accent}`;
    badge.textContent =
      this.kind === 'tip'
        ? '✦'
        : this.kind === 'warning'
        ? '!'
        : this.kind === 'danger'
        ? '×'
        : this.kind === 'info'
        ? 'i'
        : '•';

    const labelEl = document.createElement('span');
    labelEl.textContent = this.title.trim() || themeStyle.label;
    titleWrap.appendChild(badge);
    titleWrap.appendChild(labelEl);
    header.appendChild(titleWrap);

    const bodyEl = document.createElement('div');
    bodyEl.className = `mt-2 text-[14.5px] leading-[1.65] space-y-1 ${themeStyle.bodyColor}`;
    for (const ln of this.bodyLines) {
      const p = document.createElement('p');
      p.className = 'm-0';
      // Render inline math ($...$) inside callout cleanly
      const parts = ln.split(/(\$(?!\$)(?:\\.|[^$\n])+\$)/g);
      for (const part of parts) {
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const mathSpan = document.createElement('span');
          try {
            katex.render(part.slice(1, -1), mathSpan, {
              displayMode: false,
              throwOnError: false,
              strict: false,
              trust: false,
            });
          } catch {
            mathSpan.textContent = part;
          }
          p.appendChild(mathSpan);
        } else {
          p.appendChild(document.createTextNode(part));
        }
      }
      bodyEl.appendChild(p);
    }

    if (collapsible) {
      bodyEl.style.display = isOpen ? 'block' : 'none';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `w-6 h-6 rounded-full inline-flex items-center justify-center text-[12px] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] ${themeStyle.accent}`;
      toggleBtn.setAttribute('aria-label', isOpen ? 'Collapse callout' : 'Expand callout');
      toggleBtn.textContent = isOpen ? '▾' : '▸';
      toggleBtn.onmousedown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        isOpen = !isOpen;
        bodyEl.style.display = isOpen ? 'block' : 'none';
        toggleBtn.textContent = isOpen ? '▾' : '▸';
        toggleBtn.setAttribute('aria-label', isOpen ? 'Collapse callout' : 'Expand callout');
      };
      header.appendChild(toggleBtn);
    }

    card.appendChild(header);
    card.appendChild(bodyEl);

    card.onmousedown = (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.blockStart } });
      view.focus();
    };
    return card;
  }
  ignoreEvent() {
    return true;
  }
}

class CodeFenceWidget extends WidgetType {
  constructor(
    private code: string,
    private language: string,
    private theme: ThemeMode,
    private blockStart: number
  ) {
    super();
  }
  eq(other: CodeFenceWidget) {
    return (
      other.code === this.code &&
      other.language === this.language &&
      other.theme === this.theme &&
      other.blockStart === this.blockStart
    );
  }
  toDOM(view: EditorView) {
    const isMermaid = this.language.trim().toLowerCase() === 'mermaid';
    const wrap = document.createElement('div');
    wrap.className =
      'cm-rich-widget-wrap rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.05] dark:border-white/[0.06] overflow-hidden';

    const header = document.createElement('div');
    header.className =
      'flex items-center justify-between px-4 py-2 border-b border-black/[0.05] dark:border-white/[0.06]';

    const langBadge = document.createElement('span');
    langBadge.className = isMermaid
      ? 'inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#16171B] px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#006E2C] dark:text-[#5DDF7A]'
      : 'inline-flex items-center rounded-full bg-white dark:bg-[#16171B] px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#6C6C72] dark:text-[#9B9CA3]';
    langBadge.textContent = this.language.trim() || 'text';

    const rightBtns = document.createElement('div');
    rightBtns.className = 'flex items-center gap-1.5';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className =
      'rounded-full bg-white/80 dark:bg-[#16171B] px-2.5 py-1 text-[11px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4]';
    editBtn.textContent = 'Edit';
    editBtn.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({ selection: { anchor: this.blockStart } });
      view.focus();
    };

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className =
      'rounded-full bg-white dark:bg-[#16171B] px-3 py-1 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032]';
    copyBtn.textContent = 'Copy';
    copyBtn.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigator.clipboard?.writeText(this.code).catch(() => {});
      copyBtn.textContent = 'Copied ✓';
      window.setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1500);
    };

    rightBtns.appendChild(editBtn);
    rightBtns.appendChild(copyBtn);
    header.appendChild(langBadge);
    header.appendChild(rightBtns);
    wrap.appendChild(header);

    if (isMermaid) {
      const host = document.createElement('div');
      host.className =
        'p-5 overflow-hidden min-h-[84px] cursor-pointer text-center text-[12.5px] text-[#6C6C72]';
      host.textContent = 'Rendering diagram…';
      wrap.appendChild(host);

      renderMermaidIntoElement(host, this.code.trim(), this.theme).then((errMsg) => {
        if (errMsg) {
          host.replaceChildren();
          host.className = 'p-4';
          const warn = document.createElement('div');
          warn.className =
            'rounded-[14px] bg-[#FFC2D6]/45 dark:bg-[#90003D]/35 border border-[#FF2E78]/25 p-3 text-[12.5px] text-[#90003D] dark:text-[#FFC2D6]';
          const titleEl = document.createElement('div');
          titleEl.className = 'font-medium';
          titleEl.textContent = 'Mermaid syntax issue';
          const msgEl = document.createElement('div');
          msgEl.className = 'font-mono text-[11.5px] mt-0.5 break-words';
          msgEl.textContent = errMsg;
          warn.appendChild(titleEl);
          warn.appendChild(msgEl);
          host.appendChild(warn);
        }
      });

      host.onmousedown = (e) => {
        e.preventDefault();
        view.dispatch({ selection: { anchor: this.blockStart } });
        view.focus();
      };
    } else {
      const body = document.createElement('div');
      body.className = 'p-4 overflow-x-auto cursor-text';
      const pre = document.createElement('pre');
      pre.className =
        'font-mono text-[13px] leading-[1.65] text-[#18181A] dark:text-[#F2F2F4] m-0';
      const lines = this.code.split('\n');
      for (const ln of lines) {
        const div = document.createElement('div');
        div.className = 'min-h-[1.65em]';
        const toks = tokenizeCodeLine(ln, this.language);
        if (toks.length === 0) {
          div.textContent = ' ';
        } else {
          for (const t of toks) {
            const span = document.createElement('span');
            const cls = tokenClassName(t.kind);
            if (cls) span.className = cls;
            span.textContent = t.text;
            div.appendChild(span);
          }
        }
        pre.appendChild(div);
      }
      body.appendChild(pre);
      body.onmousedown = (e) => {
        e.preventDefault();
        view.dispatch({ selection: { anchor: this.blockStart } });
        view.focus();
      };
      wrap.appendChild(body);
    }

    return wrap;
  }
  ignoreEvent() {
    return true;
  }
}

class EmbedBlockWidget extends WidgetType {
  constructor(
    private target: string,
    private notePreview: { title: string; folder: string; lines: string[] } | null,
    private attachment: AttachmentRecord | null,
    private blockStart: number,
    private onOpenNote: (target: string) => void
  ) {
    super();
  }
  eq(other: EmbedBlockWidget) {
    return (
      other.target === this.target &&
      other.blockStart === this.blockStart &&
      other.attachment?.id === this.attachment?.id &&
      other.notePreview?.title === this.notePreview?.title
    );
  }
  toDOM(view: EditorView) {
    const wrap = document.createElement('div');
    wrap.className = 'cm-rich-widget-wrap';

    if (this.attachment) {
      const fig = document.createElement('figure');
      fig.className =
        'rounded-[18px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-black/[0.05] dark:border-white/[0.06] p-3 m-0 cursor-pointer';
      const img = document.createElement('img');
      img.src = this.attachment.dataUrl;
      img.alt = this.attachment.name;
      img.className = 'max-h-[380px] w-auto max-w-full rounded-[12px] mx-auto block object-contain';
      const cap = document.createElement('figcaption');
      cap.className =
        'mt-2 flex items-center justify-between px-1 font-mono text-[11.5px] text-[#6C6C72] dark:text-[#9B9CA3]';
      cap.textContent = `${this.attachment.path} · ${Math.max(1, Math.round(this.attachment.size / 1024))} KB`;
      fig.appendChild(img);
      fig.appendChild(cap);
      fig.onmousedown = (e) => {
        e.preventDefault();
        view.dispatch({ selection: { anchor: this.blockStart } });
        view.focus();
      };
      wrap.appendChild(fig);
      return wrap;
    }

    if (this.notePreview) {
      const card = document.createElement('div');
      card.className =
        'rounded-[18px] bg-[#F6F5F3]/85 dark:bg-[#1E2025]/85 border border-black/[0.06] dark:border-white/[0.08] p-4 cursor-pointer';
      const head = document.createElement('div');
      head.className =
        'flex items-center justify-between gap-2 pb-2 mb-2 border-b border-black/[0.05] dark:border-white/[0.06]';

      const info = document.createElement('div');
      const sub = document.createElement('div');
      sub.className = 'text-[10.5px] uppercase tracking-[0.05em] text-[#9A9AA1]';
      sub.textContent = `Transcluded · ${this.notePreview.folder}`;
      const title = document.createElement('div');
      title.className = 'text-[14px] font-medium text-[#18181A] dark:text-[#F2F2F4]';
      title.textContent = this.notePreview.title;
      info.appendChild(sub);
      info.appendChild(title);

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className =
        'rounded-full bg-white dark:bg-[#16171B] px-3 py-1 text-[11.5px] font-medium text-[#18181A] dark:text-[#F2F2F4] shadow-sm hover:bg-[#E4E2E4] dark:hover:bg-[#303032]';
      openBtn.textContent = 'Open ↗';
      openBtn.onmousedown = (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onOpenNote(this.notePreview!.title);
      };

      head.appendChild(info);
      head.appendChild(openBtn);
      card.appendChild(head);

      const list = document.createElement('div');
      list.className = 'space-y-1 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3]';
      for (const ln of this.notePreview.lines) {
        const p = document.createElement('p');
        p.className = 'm-0 truncate';
        p.textContent = ln;
        list.appendChild(p);
      }
      card.appendChild(list);

      card.onmousedown = (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        e.preventDefault();
        view.dispatch({ selection: { anchor: this.blockStart } });
        view.focus();
      };
      wrap.appendChild(card);
      return wrap;
    }

    const fallback = document.createElement('div');
    fallback.className =
      'rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] border border-dashed border-[#9A9AA1]/40 px-4 py-2.5 text-[13px] text-[#6C6C72] dark:text-[#9B9CA3] cursor-pointer';
    fallback.textContent = `Embed not found: ![[${this.target}]] (click to edit)`;
    fallback.onmousedown = (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.blockStart } });
      view.focus();
    };
    wrap.appendChild(fallback);
    return wrap;
  }
  ignoreEvent() {
    return true;
  }
}

function cursorOverlaps(state: EditorState, from: number, to: number): boolean {
  for (const r of state.selection.ranges) {
    if (r.from <= to && r.to >= from) return true;
  }
  return false;
}

/**
 * StateField-backed block decorations (multi-line replace widgets are legally required
 * to live in a StateField rather than a ViewPlugin in CodeMirror 6).
 */
function createLiveBlockField(
  getNotes: () => NoteRecord[],
  getAttachments: () => AttachmentRecord[],
  theme: ThemeMode,
  onOpenNote: (target: string) => void
) {
  const compute = (state: EditorState): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    const totalLines = state.doc.lines;
    let lineNo = 1;

    while (lineNo <= totalLines) {
      const line = state.doc.line(lineNo);
      const trimmed = line.text.trim();

      // 1. Fenced code block / Mermaid
      if (trimmed.startsWith('```')) {
        const lang = trimmed.slice(3).trim();
        const startPos = line.from;
        let endLineNo = lineNo + 1;
        const codeLines: string[] = [];
        let closed = false;
        while (endLineNo <= totalLines) {
          const cur = state.doc.line(endLineNo);
          if (cur.text.trim().startsWith('```')) {
            closed = true;
            break;
          }
          codeLines.push(cur.text);
          endLineNo++;
        }
        if (closed) {
          const endPos = state.doc.line(endLineNo).to;
          if (!cursorOverlaps(state, startPos, endPos)) {
            builder.add(
              startPos,
              endPos,
              Decoration.replace({
                widget: new CodeFenceWidget(codeLines.join('\n'), lang, theme, startPos),
                block: true,
              })
            );
          }
          lineNo = endLineNo + 1;
          continue;
        }
      }

      // 2. Display math block $$...$$
      if (trimmed.startsWith('$$')) {
        const startPos = line.from;
        if (trimmed.length > 4 && trimmed.endsWith('$$')) {
          if (!cursorOverlaps(state, startPos, line.to)) {
            builder.add(
              startPos,
              line.to,
              Decoration.replace({
                widget: new BlockMathWidget(trimmed.slice(2, -2), startPos),
                block: true,
              })
            );
          }
          lineNo++;
          continue;
        }
        let endLineNo = lineNo + 1;
        const mathLines: string[] = [];
        const afterOpen = trimmed.slice(2).trim();
        if (afterOpen) mathLines.push(afterOpen);
        let closed = false;
        while (endLineNo <= totalLines) {
          const cur = state.doc.line(endLineNo);
          if (cur.text.trim().endsWith('$$')) {
            const beforeClose = cur.text.trim().slice(0, -2).trim();
            if (beforeClose) mathLines.push(beforeClose);
            closed = true;
            break;
          }
          mathLines.push(cur.text);
          endLineNo++;
        }
        if (closed) {
          const endPos = state.doc.line(endLineNo).to;
          if (!cursorOverlaps(state, startPos, endPos)) {
            builder.add(
              startPos,
              endPos,
              Decoration.replace({
                widget: new BlockMathWidget(mathLines.join('\n'), startPos),
                block: true,
              })
            );
          }
          lineNo = endLineNo + 1;
          continue;
        }
      }

      // 3. Callouts > [!note|tip|warning|danger|info][+|-]
      const cm = trimmed.match(/^>\s*\[!([A-Za-z]+)\]([+-])?(?:\s+(.*))?$/);
      if (cm) {
        const startPos = line.from;
        const kind = normalizeCalloutKind(cm[1]);
        const foldState = (cm[2] as '+' | '-' | undefined) ?? null;
        const customTitle = cm[3] ?? '';
        const bodyLines: string[] = [];
        let endLineNo = lineNo;
        while (endLineNo + 1 <= totalLines) {
          const nxt = state.doc.line(endLineNo + 1);
          if (!nxt.text.trim().startsWith('>')) break;
          bodyLines.push(nxt.text.trim().replace(/^>\s?/, ''));
          endLineNo++;
        }
        const endPos = state.doc.line(endLineNo).to;
        if (!cursorOverlaps(state, startPos, endPos)) {
          builder.add(
            startPos,
            endPos,
            Decoration.replace({
              widget: new CalloutBlockWidget(kind, customTitle, foldState, bodyLines, startPos),
              block: true,
            })
          );
        }
        lineNo = endLineNo + 1;
        continue;
      }

      // 4. Embed / Transclusion ![[Target]]
      const em = trimmed.match(/^!\[\[([^\]]+)\]\]$/);
      if (em) {
        const target = em[1].split('|')[0].trim();
        const startPos = line.from;
        const endPos = line.to;
        if (!cursorOverlaps(state, startPos, endPos)) {
          const att = findAttachmentForTarget(target, getAttachments()) ?? null;
          let preview: { title: string; folder: string; lines: string[] } | null = null;
          if (!att) {
            const foundNote = findNoteForTarget(target, getNotes());
            if (foundNote) {
              const { body } = parseFrontmatter(foundNote.content);
              preview = {
                title: foundNote.title,
                folder: getFolderFromPath(foundNote.path) || 'Root',
                lines: body
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter((l) => l && !l.startsWith('```') && !l.startsWith('$$') && !l.startsWith('![['))
                  .slice(0, 3)
                  .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*]\s+\[[ xX]\]\s*/, '• ')),
              };
            }
          }
          builder.add(
            startPos,
            endPos,
            Decoration.replace({
              widget: new EmbedBlockWidget(target, preview, att, startPos, onOpenNote),
              block: true,
            })
          );
        }
      }

      lineNo++;
    }

    return builder.finish();
  };

  return StateField.define<DecorationSet>({
    create(state) {
      return compute(state);
    },
    update(decos, tr) {
      if (tr.docChanged || tr.selection) {
        return compute(tr.state);
      }
      return decos;
    },
    provide: (f) => EditorView.decorations.from(f),
  });
}

function buildLiveInlineDecorations(
  view: EditorView,
  highlightTerm?: string
): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const decos: Array<{ from: number; to: number; deco: Decoration }> = [];
  const state = view.state;

  for (const { from, to } of view.visibleRanges) {
    const text = state.doc.sliceString(from, to);
    const lines = text.split('\n');
    let offset = from;

    for (const line of lines) {
      const lineFrom = offset;
      const lineTo = offset + line.length;

      // Headings
      const hm = line.match(/^(#{1,3})\s+/);
      if (hm) {
        const lvl = hm[1].length;
        decos.push({
          from: lineFrom,
          to: lineFrom + hm[0].length,
          deco: Decoration.mark({ class: 'cm-syntax-muted' }),
        });
        decos.push({
          from: lineFrom + hm[0].length,
          to: lineTo,
          deco: Decoration.mark({ class: `cm-md-h${lvl}` }),
        });
      }

      // Checkboxes - [ ] / - [x]
      const cm = line.match(/^(\s*[-*]\s+)(\[[ xX]\])/);
      if (cm) {
        const boxStart = lineFrom + cm[1].length;
        const checked = cm[2].toLowerCase() === '[x]';
        decos.push({
          from: lineFrom,
          to: boxStart,
          deco: Decoration.mark({ class: 'cm-syntax-muted' }),
        });
        decos.push({
          from: boxStart,
          to: boxStart + 3,
          deco: Decoration.replace({ widget: new CheckboxWidget(checked, boxStart) }),
        });
        if (checked && boxStart + 4 < lineTo) {
          decos.push({
            from: boxStart + 4,
            to: lineTo,
            deco: Decoration.mark({
              attributes: { style: 'text-decoration: line-through; opacity: 0.6;' },
            }),
          });
        }
      }

      // Inline code
      const codeRe = /`([^`\n]+)`/g;
      let match: RegExpExecArray | null;
      while ((match = codeRe.exec(line)) !== null) {
        decos.push({
          from: lineFrom + match.index,
          to: lineFrom + match.index + match[0].length,
          deco: Decoration.mark({ class: 'cm-inline-code-pill' }),
        });
      }

      // Inline math $...$ (when cursor is not inside the formula)
      const mathRe = /\$(?!\$)((?:\\.|[^$\n])+)\$/g;
      while ((match = mathRe.exec(line)) !== null) {
        const mFrom = lineFrom + match.index;
        const mTo = mFrom + match[0].length;
        if (!cursorOverlaps(state, mFrom, mTo)) {
          decos.push({
            from: mFrom,
            to: mTo,
            deco: Decoration.replace({ widget: new InlineMathWidget(match[1]) }),
          });
        }
      }

      // Wiki-links [[Target]] (ignore embeds ![[Target]])
      const wikiRe = /(?<!!)\[\[([^\]]+)\]\]/g;
      while ((match = wikiRe.exec(line)) !== null) {
        const target = match[1].split('|')[0].split('#')[0].trim();
        decos.push({
          from: lineFrom + match.index,
          to: lineFrom + match.index + match[0].length,
          deco: Decoration.mark({
            class: 'cm-wikilink-pill',
            attributes: { 'data-wikilink': target },
          }),
        });
      }

      // Tags #tag
      const tagRe = /(?:^|[\s(])(#[A-Za-z][A-Za-z0-9_/-]*)/g;
      while ((match = tagRe.exec(line)) !== null) {
        const tagText = match[1];
        const tagOffset = line.indexOf(tagText, match.index);
        if (tagOffset >= 0) {
          decos.push({
            from: lineFrom + tagOffset,
            to: lineFrom + tagOffset + tagText.length,
            deco: Decoration.mark({
              class: 'cm-tag-pill',
              attributes: { 'data-tag': tagText.slice(1) },
            }),
          });
        }
      }

      // Search highlight
      if (highlightTerm && highlightTerm.trim()) {
        const escaped = highlightTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const hre = new RegExp(escaped, 'gi');
        while ((match = hre.exec(line)) !== null) {
          decos.push({
            from: lineFrom + match.index,
            to: lineFrom + match.index + match[0].length,
            deco: Decoration.mark({ class: 'cm-search-highlight' }),
          });
        }
      }

      offset = lineTo + 1;
    }
  }

  decos.sort((a, b) => a.from - b.from || a.to - b.to);
  let lastReplaceTo = -1;
  for (const d of decos) {
    if (d.from < d.to) {
      // Avoid overlapping replace ranges cleanly
      if (d.from < lastReplaceTo) continue;
      builder.add(d.from, d.to, d.deco);
      if (d.deco.spec.widget) {
        lastReplaceTo = d.to;
      }
    }
  }
  return builder.finish();
}

export const CodeMirrorEditor: React.FC<CodeMirrorEditorProps> = ({
  value,
  mode,
  theme,
  notes,
  attachments,
  highlightTerm,
  scrollToLine,
  scrollTrigger,
  onChange,
  onClickWikiLink,
  onClickTag,
  onUploadImage,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onClickWikiLinkRef = useRef(onClickWikiLink);
  const onClickTagRef = useRef(onClickTag);
  const onUploadImageRef = useRef(onUploadImage);
  const notesRef = useRef(notes);
  const attachmentsRef = useRef(attachments);

  onChangeRef.current = onChange;
  onClickWikiLinkRef.current = onClickWikiLink;
  onClickTagRef.current = onClickTag;
  onUploadImageRef.current = onUploadImage;
  notesRef.current = notes;
  attachmentsRef.current = attachments;

  const [isDraggingImage, setIsDraggingImage] = useState(false);

  // Inline [[Wiki-link]] autocomplete popover state
  const [acState, setAcState] = useState<{
    open: boolean;
    query: string;
    from: number;
    to: number;
    top: number;
    left: number;
    selectedIdx: number;
  }>({
    open: false,
    query: '',
    from: 0,
    to: 0,
    top: 0,
    left: 0,
    selectedIdx: 0,
  });

  const acMatches = useMemo(() => {
    if (!acState.open) return [];
    const raw = acState.query;
    const [noteQuery, headingQuery] = raw.split('#');
    const q = noteQuery.trim().toLowerCase();

    if (headingQuery !== undefined) {
      const targetNote = notes.find((n) => n.title.toLowerCase() === q);
      if (!targetNote) return [];
      const hq = headingQuery.trim().toLowerCase();
      return extractHeadings(targetNote.content)
        .filter((h) => !hq || h.text.toLowerCase().includes(hq))
        .slice(0, 5)
        .map((h) => ({
          id: `${targetNote.id}#${h.text}`,
          label: `${targetNote.title}#${h.text}`,
          insert: `${targetNote.title}#${h.text}`,
          sub: 'Heading',
        }));
    }

    return notes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.path.toLowerCase().includes(q))
      .slice(0, 5)
      .map((n) => ({
        id: n.id,
        label: n.title,
        insert: n.title,
        sub: getFolderFromPath(n.path) ? `${getFolderFromPath(n.path)}/` : 'Root',
      }));
  }, [acState.open, acState.query, notes]);

  const acStateRef = useRef(acState);
  const acMatchesRef = useRef(acMatches);
  acStateRef.current = acState;
  acMatchesRef.current = acMatches;

  const insertAutocomplete = (insertText: string) => {
    const view = viewRef.current;
    if (!view) return;
    const afterText = view.state.doc.sliceString(acStateRef.current.to, acStateRef.current.to + 2);
    const closing = afterText === ']]' ? '' : ']]';
    view.dispatch({
      changes: { from: acStateRef.current.from, to: acStateRef.current.to, insert: `${insertText}${closing}` },
      selection: { anchor: acStateRef.current.from + insertText.length + closing.length },
    });
    setAcState((s) => ({ ...s, open: false }));
    view.focus();
  };
  const insertAutocompleteRef = useRef(insertAutocomplete);
  insertAutocompleteRef.current = insertAutocomplete;

  const insertUploadedImage = async (file: File, pos?: number) => {
    const startView = viewRef.current;
    if (!startView) return;
    const fallbackPos = pos ?? startView.state.selection.main.head;
    const saved = await onUploadImageRef.current(file);
    if (!saved) return;
    if (!attachmentsRef.current.some((a) => a.id === saved.id)) {
      attachmentsRef.current = [...attachmentsRef.current, saved];
    }
    const activeView = viewRef.current;
    if (!activeView) return;
    const insertAt = Math.min(fallbackPos, activeView.state.doc.length);
    const snippet = `\n![[${saved.name}]]\n`;
    activeView.dispatch({
      changes: { from: insertAt, to: insertAt, insert: snippet },
      selection: { anchor: insertAt + snippet.length },
    });
    activeView.focus();
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const liveInlinePlugin = ViewPlugin.fromClass(
      class {
        decorations: DecorationSet;
        constructor(view: EditorView) {
          this.decorations =
            mode === 'live'
              ? buildLiveInlineDecorations(view, highlightTerm)
              : Decoration.none;
        }
        update(update: ViewUpdate) {
          if (update.docChanged || update.viewportChanged || update.selectionSet) {
            this.decorations =
              mode === 'live'
                ? buildLiveInlineDecorations(update.view, highlightTerm)
                : Decoration.none;
          }
        }
      },
      { decorations: (v) => v.decorations }
    );

    const domHandlers = EditorView.domEventHandlers({
      mousedown: (event) => {
        const target = event.target as HTMLElement | null;
        if (!target) return false;
        const wikiEl = target.closest('[data-wikilink]') as HTMLElement | null;
        if (wikiEl && wikiEl.dataset.wikilink) {
          event.preventDefault();
          onClickWikiLinkRef.current(wikiEl.dataset.wikilink);
          return true;
        }
        const tagEl = target.closest('[data-tag]') as HTMLElement | null;
        if (tagEl && tagEl.dataset.tag) {
          event.preventDefault();
          onClickTagRef.current(tagEl.dataset.tag);
          return true;
        }
        return false;
      },
      paste: (event, view) => {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void insertUploadedImage(file, view.state.selection.main.head);
              return true;
            }
          }
        }
        return false;
      },
      dragover: (event) => {
        if (event.dataTransfer?.types.includes('Files')) {
          event.preventDefault();
          setIsDraggingImage(true);
          return true;
        }
        return false;
      },
      dragleave: () => {
        setIsDraggingImage(false);
        return false;
      },
      drop: (event, view) => {
        setIsDraggingImage(false);
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const imgFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
        if (imgFiles.length === 0) return false;
        event.preventDefault();
        const dropPos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? view.state.selection.main.head;
        for (const img of imgFiles) {
          void insertUploadedImage(img, dropPos);
        }
        return true;
      },
    });

    const themeExt = EditorView.theme(
      {
        '&': {
          color: theme === 'dark' ? '#F2F2F4' : '#18181A',
          backgroundColor: 'transparent',
        },
        '.cm-activeLine': {
          backgroundColor: 'transparent',
        },
      },
      { dark: theme === 'dark' }
    );

    const acKeymap = Prec.highest(
      keymap.of([
        {
          key: 'ArrowDown',
          run: () => {
            if (!acStateRef.current.open) return false;
            const total = acMatchesRef.current.length + (acStateRef.current.query.trim() ? 1 : 0);
            if (total === 0) return false;
            setAcState((s) => ({ ...s, selectedIdx: (s.selectedIdx + 1) % total }));
            return true;
          },
        },
        {
          key: 'ArrowUp',
          run: () => {
            if (!acStateRef.current.open) return false;
            const total = acMatchesRef.current.length + (acStateRef.current.query.trim() ? 1 : 0);
            if (total === 0) return false;
            setAcState((s) => ({ ...s, selectedIdx: (s.selectedIdx - 1 + total) % total }));
            return true;
          },
        },
        {
          key: 'Enter',
          run: () => {
            if (!acStateRef.current.open) return false;
            const matches = acMatchesRef.current;
            const idx = acStateRef.current.selectedIdx;
            if (idx < matches.length) {
              insertAutocompleteRef.current(matches[idx].insert);
              return true;
            }
            const q = acStateRef.current.query.trim();
            if (q) {
              insertAutocompleteRef.current(q);
              return true;
            }
            return false;
          },
        },
        {
          key: 'Escape',
          run: () => {
            if (!acStateRef.current.open) return false;
            setAcState((s) => ({ ...s, open: false }));
            return true;
          },
        },
      ])
    );

    const extensions = [
      history(),
      acKeymap,
      keymap.of([...defaultKeymap, ...historyKeymap]),
      markdown(),
      EditorView.lineWrapping,
      liveInlinePlugin,
      domHandlers,
      themeExt,
      EditorView.updateListener.of((update) => {
        const isOnlyExternalSync =
          update.transactions.length > 0 &&
          update.transactions.every((tr) => tr.annotation(externalSyncAnnotation));
        if (update.docChanged && !isOnlyExternalSync) {
          onChangeRef.current(update.state.doc.toString());
        }
        if (update.docChanged || update.selectionSet) {
          const pos = update.state.selection.main.head;
          const line = update.state.doc.lineAt(pos);
          const before = line.text.slice(0, pos - line.from);
          const openIdx = before.lastIndexOf('[[');
          const closeIdx = before.lastIndexOf(']]');
          if (openIdx !== -1 && openIdx > closeIdx) {
            const query = before.slice(openIdx + 2);
            if (query.length <= 40 && !query.includes('\n')) {
              const coords = update.view.coordsAtPos(pos);
              const rect = containerRef.current?.getBoundingClientRect();
              setAcState({
                open: true,
                query,
                from: line.from + openIdx + 2,
                to: pos,
                top: coords && rect ? coords.bottom - rect.top + 8 : 36,
                left:
                  coords && rect
                    ? Math.max(0, Math.min(rect.width - 280, coords.left - rect.left))
                    : 0,
                selectedIdx: 0,
              });
              return;
            }
          }
          setAcState((s) => (s.open ? { ...s, open: false } : s));
        }
      }),
    ];

    if (mode === 'live') {
      extensions.push(
        createLiveBlockField(
          () => notesRef.current,
          () => attachmentsRef.current,
          theme,
          (target) => onClickWikiLinkRef.current(target)
        )
      );
    }

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    if (mode === 'source') {
      view.dom.classList.add('cm-source-mode');
    }
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Re-create view when switching mode/theme/highlight
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, theme, highlightTerm]);

  // Keep doc synced when external note changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        annotations: externalSyncAnnotation.of(true),
      });
    }
  }, [value]);

  // Scroll straight to search match / target line when triggered from Global Search
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (scrollToLine != null && scrollToLine >= 0) {
      const targetLineNo = Math.min(view.state.doc.lines, Math.max(1, scrollToLine + 1));
      const lineInfo = view.state.doc.line(targetLineNo);
      view.dispatch({
        effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
      });
      return;
    }
    if (highlightTerm && highlightTerm.trim()) {
      const docText = view.state.doc.toString().toLowerCase();
      const idx = docText.indexOf(highlightTerm.trim().toLowerCase());
      if (idx !== -1) {
        view.dispatch({
          effects: EditorView.scrollIntoView(idx, { y: 'center' }),
        });
      }
    }
  }, [scrollToLine, scrollTrigger, highlightTerm]);

  return (
    <div
      className={`relative flex-1 min-h-[320px] transition-all ${
        isDraggingImage ? 'cm-drop-active' : ''
      }`}
    >
      <div ref={containerRef} className="w-full" />

      {isDraggingImage && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-[18px] bg-emerald-mist/40 dark:bg-[#003914]/40 backdrop-blur-[2px]">
          <span className="frosted-pill rounded-full px-4 py-2 text-[13px] font-medium text-[#003914] dark:text-[#C6FFC7] shadow-sm">
            Drop image to save in attachments/ &amp; embed
          </span>
        </div>
      )}

      {/* Inline [[Wiki-link]] Autocomplete Frosted Popover */}
      {acState.open && (
        <div
          style={{ top: `${acState.top}px`, left: `${acState.left}px` }}
          className="absolute z-40 w-[290px] frosted-pill rounded-[24px] p-2 shadow-[0_18px_42px_rgba(18,18,20,0.12)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.55)] border border-white/90 dark:border-white/[0.08] flex flex-col gap-1"
        >
          <div className="px-2.5 py-1 flex items-center justify-between">
            <span className="text-[11.5px] font-medium text-[#6C6C72] dark:text-[#9B9CA3]">
              Link to Note
            </span>
            <span className="font-mono text-[10.5px] text-[#9A9AA1]">Enter</span>
          </div>
          {acMatches.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertAutocomplete(m.insert);
              }}
              className={`w-full flex items-center justify-between rounded-full px-3 py-1.5 text-left transition-colors ${
                idx === acState.selectedIdx
                  ? 'bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11]'
                  : 'text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                <span className="text-[12.5px] font-medium truncate">{m.label}</span>
              </span>
              <span className="text-[11px] opacity-70 shrink-0 ml-2">{m.sub}</span>
            </button>
          ))}
          {acState.query.trim() && (
            <>
              <div className="h-px bg-[#E4E2E4]/60 dark:bg-white/[0.08] my-0.5" />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertAutocomplete(acState.query.trim());
                }}
                className="w-full flex items-center gap-2 rounded-full px-3 py-1.5 text-left text-emerald-deep dark:text-emerald-mid hover:bg-emerald-mist/40 dark:hover:bg-[#003914]"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="text-[12.5px] font-medium truncate">
                  Create &ldquo;{acState.query.trim()}&rdquo;
                </span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
