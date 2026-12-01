import { formatDate, getTodayDateString } from './formatters';

export type PeriodType = 'ALL' | 'CURRENT_MONTH' | 'CURRENT_YEAR' | 'CUSTOM';

export interface PeriodFilterState {
  type: PeriodType;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export function createInitialPeriod(defaultType: PeriodType = 'ALL'): PeriodFilterState {
  const today = getTodayDateString();
  const monthStart = `${today.slice(0, 7)}-01`;
  return {
    type: defaultType,
    startDate: monthStart,
    endDate: today
  };
}

export function getPeriodBounds(filter: PeriodFilterState): { start: string; end: string } {
  const today = getTodayDateString();
  const [yearStr, monthStr] = today.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);

  switch (filter.type) {
    case 'CURRENT_MONTH': {
      const lastDay = new Date(year, month, 0).getDate();
      const lastDayStr = String(lastDay).padStart(2, '0');
      return {
        start: `${yearStr}-${monthStr}-01`,
        end: `${yearStr}-${monthStr}-${lastDayStr}`
      };
    }
    case 'CURRENT_YEAR':
      return {
        start: `${yearStr}-01-01`,
        end: `${yearStr}-12-31`
      };
    case 'CUSTOM': {
      const s = filter.startDate || '';
      const e = filter.endDate || '';
      if (s && e && s > e) {
        return { start: e, end: s };
      }
      return { start: s, end: e };
    }
    case 'ALL':
    default:
      return { start: '', end: '' };
  }
}

export function isDateInPeriod(dateStr: string | undefined, filter: PeriodFilterState): boolean {
  if (filter.type === 'ALL') return true;
  if (!dateStr) return false;

  const normalized = dateStr.slice(0, 10);
  const { start, end } = getPeriodBounds(filter);

  if (start && normalized < start) return false;
  if (end && normalized > end) return false;
  return true;
}

export function getPeriodDisplayTitle(filter: PeriodFilterState): string {
  switch (filter.type) {
    case 'CURRENT_MONTH':
      return 'Current Month';
    case 'CURRENT_YEAR':
      return 'Current Year';
    case 'CUSTOM':
      return 'Custom Period';
    case 'ALL':
    default:
      return 'All Time';
  }
}

export function getPeriodRangeSubtitle(filter: PeriodFilterState): string {
  if (filter.type === 'ALL') return 'All recorded dates';

  const { start, end } = getPeriodBounds(filter);
  if (filter.type === 'CURRENT_MONTH') {
    const now = new Date();
    return now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }
  if (filter.type === 'CURRENT_YEAR') {
    return `Jan – Dec ${getTodayDateString().slice(0, 4)}`;
  }
  if (start && end) {
    return `${formatDate(start)} – ${formatDate(end)}`;
  }
  if (start) return `From ${formatDate(start)}`;
  if (end) return `Up to ${formatDate(end)}`;
  return 'Select start & end dates';
}
