export type CategoryGroup = 'expenses' | 'bills' | 'health';

interface CustomCategoryStore {
  custom: Record<CategoryGroup, string[]>;
  defaults: Partial<Record<CategoryGroup, string>>;
}

function getStorageKey(email: string): string {
  return `scorpio_custom_categories_${(email || 'guest').toLowerCase()}`;
}

function loadStore(email: string): CustomCategoryStore {
  try {
    const raw = localStorage.getItem(getStorageKey(email));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomCategoryStore>;
      return {
        custom: {
          expenses: Array.isArray(parsed.custom?.expenses) ? parsed.custom.expenses : [],
          bills: Array.isArray(parsed.custom?.bills) ? parsed.custom.bills : [],
          health: Array.isArray(parsed.custom?.health) ? parsed.custom.health : []
        },
        defaults: parsed.defaults || {}
      };
    }
  } catch {
    // ignore malformed storage
  }
  return {
    custom: { expenses: [], bills: [], health: [] },
    defaults: {}
  };
}

function saveStore(email: string, store: CustomCategoryStore): void {
  try {
    localStorage.setItem(getStorageKey(email), JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function getCategoriesForGroup(email: string, group: CategoryGroup, builtIn: string[]): string[] {
  const store = loadStore(email);
  const merged = [...builtIn];
  for (const item of store.custom[group]) {
    if (item && !merged.includes(item)) {
      merged.push(item);
    }
  }
  return merged;
}

export function addCustomCategory(email: string, group: CategoryGroup, name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return loadStore(email).custom[group];
  const store = loadStore(email);
  if (!store.custom[group].includes(trimmed)) {
    store.custom[group].push(trimmed);
    saveStore(email, store);
  }
  return store.custom[group];
}

export function getDefaultCategory(email: string, group: CategoryGroup, fallback: string): string {
  const store = loadStore(email);
  return store.defaults[group] || fallback;
}

export function setDefaultCategory(email: string, group: CategoryGroup, name: string): void {
  const store = loadStore(email);
  store.defaults[group] = name;
  saveStore(email, store);
}
