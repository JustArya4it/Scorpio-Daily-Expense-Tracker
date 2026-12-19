import React from 'react';
import { Tag as TagIcon, User } from 'lucide-react';

interface TagInputProps {
  value: string;
  onChange: (val: string) => void;
  label?: string;
  placeholder?: string;
  suggestedTags?: string[];
}

const DEFAULT_SUGGESTIONS = ['Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'];

export const TagInput: React.FC<TagInputProps> = ({
  value,
  onChange,
  label = 'Tag / For Whom (Optional)',
  placeholder = 'e.g. Dad, Mom, Self, Child',
  suggestedTags = DEFAULT_SUGGESTIONS
}) => {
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

      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3.5 py-2 pl-9 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-violet-500"
        />
        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
      </div>

      {/* Quick Suggestion Chips */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span className="text-[10px] text-slate-400 font-medium mr-0.5">Quick:</span>
        {suggestedTags.map(tag => {
          const isSelected = value.trim().toLowerCase() === tag.toLowerCase();
          return (
            <button
              key={tag}
              type="button"
              onClick={() => onChange(isSelected ? '' : tag)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition border ${
                isSelected
                  ? 'bg-violet-600 text-white border-violet-600 shadow-sm shadow-violet-600/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
};
