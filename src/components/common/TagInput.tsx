import React, { useState } from 'react';
import { Tag as TagIcon, Plus } from 'lucide-react';

interface TagInputProps {
  value: string;
  onChange: (val: string) => void;
  label?: string;
  placeholder?: string;
  suggestedTags?: string[];
}

const DEFAULT_SUGGESTIONS = ['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family', 'Other'];
const CUSTOM_TAGS_STORAGE = 'scorpio_custom_tags_v1';

function loadCustomTags(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TAGS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string' && t.trim().length > 0) : [];
  } catch {
    return [];
  }
}

export const TagInput: React.FC<TagInputProps> = ({
  value,
  onChange,
  label = 'Tag / For Whom (Optional)',
  suggestedTags = DEFAULT_SUGGESTIONS
}) => {
  const [customTags, setCustomTags] = useState<string[]>(() => loadCustomTags());
  const [adding, setAdding] = useState(false);
  const [newTag, setNewTag] = useState('');

  const allTags = Array.from(new Set([...suggestedTags, ...customTags]));

  const handleAddTag = () => {
    const trimmed = newTag.trim();
    if (!trimmed) return;
    if (!allTags.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
      const next = [...customTags, trimmed];
      setCustomTags(next);
      try {
        localStorage.setItem(CUSTOM_TAGS_STORAGE, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    onChange(trimmed);
    setNewTag('');
    setAdding(false);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <TagIcon className="w-3.5 h-3.5 text-violet-500" />
          {label}
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[11px] text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition"
          >
            Clear
          </button>
        )}
      </div>

      {/* Tag Buttons Only + Add (+) Button */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {allTags.map(tag => {
          const isSelected = value.trim().toLowerCase() === tag.toLowerCase();
          return (
            <button
              key={tag}
              type="button"
              onClick={() => onChange(isSelected ? '' : tag)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition border ${
                isSelected
                  ? 'bg-violet-600 text-white border-violet-600 shadow-sm shadow-violet-600/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tag}
            </button>
          );
        })}

        {adding ? (
          <div className="inline-flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={newTag}
              onChange={e => setNewTag(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTag();
                } else if (e.key === 'Escape') {
                  setAdding(false);
                  setNewTag('');
                }
              }}
              placeholder="New tag..."
              className="w-24 px-2.5 py-1 rounded-full bg-slate-50 dark:bg-slate-800 border border-violet-400 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddTag}
              className="px-2.5 py-1 rounded-full bg-violet-600 text-white text-xs font-bold"
            >
              Add
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            title="Add new tag"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border border-dashed border-violet-400 text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40 transition"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
