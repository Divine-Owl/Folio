import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { FrontmatterMap, PropertyValue } from '../core/types';

interface PropertiesPanelProps {
  frontmatter: FrontmatterMap;
  onChange: (next: FrontmatterMap) => void;
}

const STATUS_OPTIONS = ['Backlog', 'In Progress', 'Review', 'Done', 'Archived'];
const PRIORITY_OPTIONS = ['P1', 'P2', 'P3'];

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ frontmatter, onChange }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newType, setNewType] = useState<'text' | 'number' | 'date' | 'boolean' | 'tags' | 'select'>('text');

  const entries = Object.entries(frontmatter);

  const updateKey = (key: string, value: PropertyValue) => {
    onChange({ ...frontmatter, [key]: value });
  };

  const removeKey = (key: string) => {
    const next = { ...frontmatter };
    delete next[key];
    onChange(next);
  };

  const handleAddProperty = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newKey.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!cleaned) return;
    let initial: PropertyValue = '';
    if (newType === 'number') initial = 0;
    else if (newType === 'boolean') initial = false;
    else if (newType === 'tags') initial = [];
    else if (newType === 'date') initial = new Date().toISOString().slice(0, 10);
    else if (newType === 'select') initial = 'In Progress';
    onChange({ ...frontmatter, [cleaned]: initial });
    setNewKey('');
    setAdding(false);
  };

  const renderFieldInput = (key: string, value: PropertyValue) => {
    if (Array.isArray(value)) {
      return (
        <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
          {value.map((tag, idx) => (
            <span
              key={`${tag}-${idx}`}
              className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#16171B] px-2.5 py-0.5 text-[12px] text-[#18181A] dark:text-[#F2F2F4]"
            >
              {key === 'tags' ? `#${tag.replace(/^#/, '')}` : tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={() => updateKey(key, value.filter((_, i) => i !== idx))}
                className="text-[#9A9AA1] hover:text-[#18181A] dark:hover:text-[#F2F2F4]"
              >
                <X className="w-2.5 h-2.5" strokeWidth={2} />
              </button>
            </span>
          ))}
          <input
            type="text"
            placeholder="+ tag"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                e.preventDefault();
                updateKey(key, [...value, e.currentTarget.value.trim().replace(/^#/, '')]);
                e.currentTarget.value = '';
              }
            }}
            className="w-16 bg-transparent border-0 p-0 text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] placeholder:text-[#9A9AA1] focus:outline-none focus:ring-0"
          />
        </div>
      );
    }

    if (typeof value === 'boolean') {
      return (
        <button
          type="button"
          onClick={() => updateKey(key, !value)}
          className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
            value ? 'bg-emerald-vitality justify-end' : 'bg-[#E4E2E4] dark:bg-[#303032] justify-start'
          }`}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
        </button>
      );
    }

    if (typeof value === 'number') {
      return (
        <input
          type="number"
          value={value}
          onChange={(e) => updateKey(key, Number(e.target.value))}
          className="w-24 rounded-full bg-white dark:bg-[#16171B] border-0 px-3 py-1 text-[12px] text-[#18181A] dark:text-[#F2F2F4] tabular-nums focus:outline-none focus:ring-1 focus:ring-[#18181A]/20 dark:focus:ring-white/20"
        />
      );
    }

    if (key === 'status') {
      const tone =
        value === 'Done' || value === 'In Progress'
          ? 'bg-[#D8E2D8] text-[#003914] dark:bg-[#003914] dark:text-[#C6FFC7]'
          : value === 'Review'
          ? 'bg-solar-amber/20 text-solar-deep dark:bg-solar-amber/25 dark:text-[#FFB690]'
          : 'bg-white dark:bg-[#16171B] text-[#18181A] dark:text-[#F2F2F4]';
      return (
        <select
          value={String(value)}
          onChange={(e) => updateKey(key, e.target.value)}
          className={`rounded-full border-0 px-3 py-1 text-[12px] font-medium cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#18181A]/20 ${tone}`}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt} value={opt} className="bg-white dark:bg-[#16171B] text-[#18181A] dark:text-[#F2F2F4]">
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (key === 'priority') {
      return (
        <select
          value={String(value)}
          onChange={(e) => updateKey(key, e.target.value)}
          className="rounded-full bg-white dark:bg-[#16171B] border-0 px-3 py-1 text-[12px] font-medium text-[#18181A] dark:text-[#F2F2F4] cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#18181A]/20"
        >
          {PRIORITY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }

    if (key === 'due' || key === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
      return (
        <input
          type="date"
          value={String(value)}
          onChange={(e) => updateKey(key, e.target.value)}
          className="rounded-full bg-white dark:bg-[#16171B] border-0 px-3 py-1 text-[12px] text-[#18181A] dark:text-[#F2F2F4] focus:outline-none focus:ring-1 focus:ring-[#18181A]/20"
        />
      );
    }

    return (
      <input
        type="text"
        value={String(value)}
        onChange={(e) => updateKey(key, e.target.value)}
        className="min-w-0 flex-1 rounded-full bg-white dark:bg-[#16171B] border-0 px-3 py-1 text-[12px] text-[#18181A] dark:text-[#F2F2F4] focus:outline-none focus:ring-1 focus:ring-[#18181A]/20 dark:focus:ring-white/20"
      />
    );
  };

  return (
    <section className="rounded-[16px] bg-[#F6F5F3] dark:bg-[#1E2025] p-4 flex flex-col gap-2.5">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex items-center justify-between text-left w-full"
      >
        <span className="text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] tabular-nums">
          Properties · {entries.length}
        </span>
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[#6C6C72] dark:text-[#9B9CA3]" strokeWidth={1.5} />
        )}
      </button>

      {!collapsed && (
        <>
          {entries.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
              {entries.map(([key, value]) => (
                <div key={key} className="group flex items-center gap-2 min-w-0">
                  <span className="text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] w-16 shrink-0 capitalize truncate">
                    {key}
                  </span>
                  {renderFieldInput(key, value)}
                  <button
                    type="button"
                    onClick={() => removeKey(key)}
                    aria-label={`Delete ${key}`}
                    className="opacity-0 group-hover:opacity-100 text-[#9A9AA1] hover:text-rose-deep dark:hover:text-rose-mid transition-opacity shrink-0"
                  >
                    <X className="w-3 h-3" strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {adding ? (
            <form onSubmit={handleAddProperty} className="flex flex-wrap items-center gap-2 pt-1">
              <input
                autoFocus
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="Property name"
                className="rounded-full bg-white dark:bg-[#16171B] border-0 px-3 py-1 text-[12px] text-[#18181A] dark:text-[#F2F2F4] focus:outline-none focus:ring-1 focus:ring-[#18181A]/20"
              />
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as typeof newType)}
                className="rounded-full bg-white dark:bg-[#16171B] border-0 px-2.5 py-1 text-[12px] text-[#6C6C72] dark:text-[#9B9CA3]"
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
                <option value="boolean">Boolean</option>
                <option value="tags">Tags</option>
                <option value="select">Select</option>
              </select>
              <button
                type="submit"
                className="rounded-full bg-[#18181A] text-white dark:bg-[#F2F2F4] dark:text-[#0D0E11] px-3 py-1 text-[12px] font-medium"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="text-[12px] text-[#6C6C72] dark:text-[#9B9CA3] px-2"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div>
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[#6C6C72] dark:text-[#9B9CA3] hover:text-[#18181A] dark:hover:text-[#F2F2F4] pt-0.5"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Add property</span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
