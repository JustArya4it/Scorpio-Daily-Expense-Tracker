import React, { useState } from 'react';
import { ArrowDown, ArrowUp, FolderPlus, Plus, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  addCustomCategory,
  getCategoriesForGroup,
  getDefaultCategory,
  moveCategory,
  setDefaultCategory,
  type CategoryGroup
} from '../../utils/customCategories';

const GROUP_CONFIG: {
  group: CategoryGroup;
  label: string;
  builtIn: string[];
  fallback: string;
}[] = [
  {
    group: 'expenses',
    label: 'Expenses',
    builtIn: [
      'Food & Dining',
      'Travel & Fuel',
      'Groceries',
      'Shopping',
      'Health & Medical',
      'Entertainment',
      'Utilities',
      'Education',
      'Personal Care',
      'Lend Money',
      'Send Money',
      'Other'
    ],
    fallback: 'Food & Dining'
  },
  {
    group: 'bills',
    label: 'Bills',
    builtIn: [
      'Credit Card',
      'Electricity',
      'Water',
      'Gas',
      'Internet/Broadband',
      'Mobile',
      'Insurance',
      'Rent',
      'Other'
    ],
    fallback: 'Credit Card'
  },
  {
    group: 'health',
    label: 'Health',
    builtIn: [
      'Doctor Consultation',
      'Pharmacy & Medicines',
      'Lab Tests',
      'Hospitalization',
      'Equipment',
      'Other'
    ],
    fallback: 'Doctor Consultation'
  }
];

export const CategorySettingsSection: React.FC = () => {
  const { user } = useAuth();
  const email = user?.email || 'guest';

  const [activeGroup, setActiveGroup] = useState<CategoryGroup>('expenses');
  const [newCategory, setNewCategory] = useState('');
  const [, setVersion] = useState(0);

  const current = GROUP_CONFIG.find(g => g.group === activeGroup)!;
  const categories = getCategoriesForGroup(email, current.group, current.builtIn);
  const defaultCat = getDefaultCategory(email, current.group, current.fallback);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    addCustomCategory(email, current.group, trimmed);
    setNewCategory('');
    setVersion(v => v + 1);
  };

  const handleSetDefault = (cat: string) => {
    setDefaultCategory(email, current.group, cat);
    setVersion(v => v + 1);
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    moveCategory(email, current.group, current.builtIn, index, direction);
    setVersion(v => v + 1);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderPlus className="w-5 h-5 text-indigo-500" />
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-white">
              Categories &amp; Default Selection
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add custom categories and choose the default category for manual entries.
            </p>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        {GROUP_CONFIG.map(g => (
          <button
            key={g.group}
            type="button"
            onClick={() => setActiveGroup(g.group)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeGroup === g.group
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleAdd} className="flex items-center gap-2">
        <input
          type="text"
          value={newCategory}
          onChange={e => setNewCategory(e.target.value)}
          placeholder={`Add custom ${current.label.toLowerCase()} category...`}
          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </form>

      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
        {categories.map((cat, idx) => {
          const isDefault = cat === defaultCat;
          return (
            <div
              key={cat}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                isDefault
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSetDefault(cat)}
                title={isDefault ? 'Default category' : 'Click to set as default'}
                className="flex items-center gap-1.5 text-left flex-1 min-w-0"
              >
                <Star className={`w-3.5 h-3.5 shrink-0 ${isDefault ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
                <span className="truncate">{cat}</span>
                {isDefault && <span className="text-[10px] opacity-80 shrink-0">(Default)</span>}
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, 'up')}
                  title="Move up"
                  className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 transition"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === categories.length - 1}
                  onClick={() => handleMove(idx, 'down')}
                  title="Move down"
                  className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 transition"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
