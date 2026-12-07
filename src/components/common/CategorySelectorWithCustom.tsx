import React, { useState } from 'react';
import { Plus, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  addCustomCategory,
  getCategoriesForGroup,
  getDefaultCategory,
  setDefaultCategory,
  type CategoryGroup
} from '../../utils/customCategories';

interface CategorySelectorWithCustomProps {
  group: CategoryGroup;
  builtInCategories: string[];
  value: string;
  onChange: (val: string) => void;
  fallbackDefault: string;
  label?: string;
}

export const CategorySelectorWithCustom: React.FC<CategorySelectorWithCustomProps> = ({
  group,
  builtInCategories,
  value,
  onChange,
  fallbackDefault,
  label = 'Category'
}) => {
  const { user } = useAuth();
  const email = user?.email || 'guest';

  const [categories, setCategories] = useState<string[]>(() =>
    getCategoriesForGroup(email, group, builtInCategories)
  );
  const [defaultCat, setDefaultCat] = useState<string>(() =>
    getDefaultCategory(email, group, fallbackDefault)
  );
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');

  const handleAdd = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    addCustomCategory(email, group, trimmed);
    const updated = getCategoriesForGroup(email, group, builtInCategories);
    setCategories(updated);
    onChange(trimmed);
    setNewName('');
    setAdding(false);
  };

  const handleSetDefault = () => {
    setDefaultCategory(email, group, value);
    setDefaultCat(value);
  };

  const isDefault = defaultCat === value;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSetDefault}
            title={isDefault ? 'Current default category' : 'Mark as default category'}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition ${
              isDefault
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Star className={`w-3 h-3 ${isDefault ? 'fill-amber-500 text-amber-500' : ''}`} />
            {isDefault ? 'Default' : 'Set Default'}
          </button>
          <button
            type="button"
            onClick={() => setAdding(prev => !prev)}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 transition"
          >
            <Plus className="w-3 h-3" />
            Add
          </button>
        </div>
      </div>

      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {categories.map(cat => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
      </select>

      {adding && (
        <div className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={newName}
            onChange={e => setNewName(e.target.value)}
            placeholder="New category name..."
            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
};
