import type { RetroGameId } from '../types';

export interface ScorecardEntry {
  id: string;
  gameId: RetroGameId;
  mode: 'solo' | 'passplay' | 'remote';
  result: 'win' | 'loss' | 'draw';
  score?: number;
  opponent?: string;
  timestamp: number;
}

export interface HeldGameState {
  gameId: RetroGameId;
  stateJson: string;
  label: string;
  savedAt: number;
}

const SCORECARD_KEY = 'scorpio_game_scorecard_v1';
const HELD_GAMES_KEY = 'scorpio_held_games_v1';

export function getScorecardEntries(gameId?: RetroGameId): ScorecardEntry[] {
  try {
    const raw = localStorage.getItem(SCORECARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScorecardEntry[];
    if (!Array.isArray(parsed)) return [];
    return gameId ? parsed.filter((e) => e.gameId === gameId) : parsed;
  } catch {
    return [];
  }
}

export function recordGameMatch(entry: Omit<ScorecardEntry, 'id' | 'timestamp'>): void {
  try {
    const existing = getScorecardEntries();
    const next: ScorecardEntry = {
      ...entry,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now()
    };
    const updated = [next, ...existing].slice(0, 100);
    localStorage.setItem(SCORECARD_KEY, JSON.stringify(updated));
  } catch {}
}

export function clearScorecard(): void {
  try {
    localStorage.removeItem(SCORECARD_KEY);
  } catch {}
}

export function getHeldGamesMap(): Partial<Record<RetroGameId, HeldGameState>> {
  try {
    const raw = localStorage.getItem(HELD_GAMES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<RetroGameId, HeldGameState>>;
  } catch {
    return {};
  }
}

export function getHeldGame(gameId: RetroGameId): HeldGameState | null {
  const map = getHeldGamesMap();
  return map[gameId] ?? null;
}

export function saveHeldGame(gameId: RetroGameId, stateJson: string, label: string): void {
  try {
    const map = getHeldGamesMap();
    map[gameId] = {
      gameId,
      stateJson,
      label,
      savedAt: Date.now()
    };
    localStorage.setItem(HELD_GAMES_KEY, JSON.stringify(map));
  } catch {}
}

export function clearHeldGame(gameId: RetroGameId): void {
  try {
    const map = getHeldGamesMap();
    delete map[gameId];
    localStorage.setItem(HELD_GAMES_KEY, JSON.stringify(map));
  } catch {}
}
