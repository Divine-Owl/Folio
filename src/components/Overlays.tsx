import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Columns2,
  Copy,
  Edit3,
  FolderInput,
  History,
  Link2,
  Pin,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ContextMenuState, NoteRecord, ToastItem } from '../core/types';

interface ContextMenuProps {
  menu: ContextMenuState | null;
  folders: string[];
  onClose: () => void;
  onOpenSplit: (note: NoteRecord) => void;
  onRename: (note: NoteRecord) => void;
  onDuplicate: (note: NoteRecord) => void;
  onTogglePin: (note: NoteRecord) => void;
  onViewHistory: (note: NoteRecord) => void;
  onCopyLink: (note: NoteRecord) => void;
  onMoveToFolder: (note: NoteRecord, folder: string) => void;
  onTrash: (note: NoteRecord) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  menu,
  folders,
  onClose,
  onOpenSplit,
  onRename,
  onDuplicate,
  onTogglePin,
  onViewHistory,
  onCopyLink,
  onMoveToFolder,
  onTrash,
}) => {
  const [showFolders, setShowFolders] = useState(false);

  useEffect(() => {
    setShowFolders(false);
    if (!menu) return;
    const handle = () => onClose();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('click', handle);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('click', handle);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const left = Math.min(menu.x, window.innerWidth - 230);
  const top = Math.min(menu.y, window.innerHeight - 310);

  return (
    <div
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      className="frosted-modal pane-shadow fixed z-50 w-[216px] rounded-[18px] border border-white/80 dark:border-white/[0.08] p-1.5 text-[13px]"
    >
      <button
        type="button"
        onClick={() => {
          onOpenSplit(menu.note);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
      >
        <Columns2 className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
        Open in Split Pane
      </button>

      <button
        type="button"
        onClick={() => {
          onRename(menu.note);
          onClose();
        }}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
      >
        <span className="inline-flex items-center gap-2.5">
          <Edit3 className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
          Rename & Update Links
        </span>
        <kbd className="text-[10.5px] font-mono text-[#9A9AA1]">F2</kbd>
      </button>

      <button
        type="button"
        onClick={() => {
          onDuplicate(menu.note);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
      >
        <Copy className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
        Duplicate Note
      </button>

      <button
        type="button"
        onClick={() => {
          onTogglePin(menu.note);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
      >
        <Pin className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
        {menu.note.pinned ? 'Unpin Note' : 'Pin Note'}
      </button>

      <button
        type="button"
        onClick={() => {
          onViewHistory(menu.note);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
      >
        <History className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
        View History
      </button>

      <button
        type="button"
        onClick={() => {
          onCopyLink(menu.note);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
      >
        <Link2 className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
        Copy [[link]]
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => setShowFolders((s) => !s)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
        >
          <span className="inline-flex items-center gap-2.5">
            <FolderInput className="w-3.5 h-3.5 text-[#6C6C72]" strokeWidth={1.5} />
            Move to Folder
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.5} />
        </button>

        {showFolders && (
          <div className="frosted-modal pane-shadow absolute left-full top-0 ml-1.5 w-[170px] rounded-[16px] border border-white/80 dark:border-white/[0.08] p-1.5 max-h-[220px] overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onMoveToFolder(menu.note, '');
                onClose();
              }}
              className="w-full text-left px-3 py-1.5 rounded-[10px] text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025]"
            >
              Root
            </button>
            {folders.map((folder) => (
              <button
                key={folder}
                type="button"
                onClick={() => {
                  onMoveToFolder(menu.note, folder);
                  onClose();
                }}
                className="w-full text-left px-3 py-1.5 rounded-[10px] text-[12.5px] text-[#18181A] dark:text-[#F2F2F4] hover:bg-[#F6F5F3] dark:hover:bg-[#1E2025] truncate"
              >
                {folder}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="my-1 h-px bg-black/[0.06] dark:bg-white/[0.07]" />

      <button
        type="button"
        onClick={() => {
          onTrash(menu.note);
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[12px] text-[#BA1A1A] dark:text-[#FF70A2] hover:bg-[#FFC2D6]/40 dark:hover:bg-[#90003D]/30"
      >
        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
        Move to Trash
      </button>
    </div>
  );
};

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastStack: React.FC<ToastStackProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-[360px]">
      {toasts.map((t) => {
        const dotColor =
          t.tone === 'emerald'
            ? '#2FB858'
            : t.tone === 'amber'
            ? '#FF7614'
            : t.tone === 'rose'
            ? '#FF2E78'
            : '#9A9AA1';
        return (
          <div
            key={t.id}
            className="frosted-modal pane-shadow flex items-center gap-3 pl-3.5 pr-2.5 py-2.5 rounded-full border border-white/85 dark:border-white/[0.08] text-[13px] text-[#18181A] dark:text-[#F2F2F4]"
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: dotColor }}
            />
            <span className="flex-1 leading-snug">{t.message}</span>
            {t.onUndo && (
              <button
                type="button"
                onClick={async () => {
                  await t.onUndo?.();
                  onDismiss(t.id);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] shrink-0"
              >
                <Undo2 className="w-3 h-3" strokeWidth={1.75} />
                {t.undoLabel ?? 'Undo'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4] shrink-0"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
