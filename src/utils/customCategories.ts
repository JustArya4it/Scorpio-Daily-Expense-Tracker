export type CategoryGroup = 'expenses' | 'bills' | 'health';

interface CustomCategoryStore {
  custom: Record<CategoryGroup, string[]>;
  defaults: Partial<Record<CategoryGroup, string>>;
  order?: Partial<Record<CategoryGroup, string[]>>;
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
        defaults: parsed.defaults || {},
        order: parsed.order || {}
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
  const savedOrder = store.order?.[group];
  if (!savedOrder || savedOrder.length === 0) {
    return merged;
  }
  const ordered: string[] = [];
  for (const item of savedOrder) {
    if (merged.includes(item) && !ordered.includes(item)) {
      ordered.push(item);
    }
  }
  for (const item of merged) {
    if (!ordered.includes(item)) {
      ordered.push(item);
    }
  }
  return ordered;
}

export function moveCategory(
  email: string,
  group: CategoryGroup,
  builtIn: string[],
  index: number,
  direction: 'up' | 'down'
): string[] {
  const list = [...getCategoriesForGroup(email, group, builtIn)];
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= list.length || targetIndex < 0 || targetIndex >= list.length) {
    return list;
  }
  [list[index], list[targetIndex]] = [list[targetIndex], list[index]];
  const store = loadStore(email);
  store.order = { ...(store.order || {}), [group]: list };
  saveStore(email, store);
  return list;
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
