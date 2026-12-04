import type { GameHighScores, RemoteGameSession, RetroGameId } from '../types';
import { normalizeEmail } from './familyMessages';

export interface RetroGameMeta {
  id: RetroGameId;
  title: string;
  subtitle: string;
  group: 'together' | 'solo';
  supportsRemote: boolean;
  supportsPassPlay: boolean;
  supportsSoloOrBot: boolean;
  accentGradient: string;
  badgeLabel: string;
  scoreLabel: string;
}

export const RETRO_GAMES_CATALOG: RetroGameMeta[] = [
  {
    id: 'go',
    title: 'Classic Go (9×9)',
    subtitle: 'Place stones to surround territory & capture enemy groups',
    group: 'together',
    supportsRemote: true,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-emerald-600 to-teal-500',
    badgeLabel: 'Strategy • 9×9',
    scoreLabel: 'Wins'
  },
  {
    id: 'connect4',
    title: 'Connect 4',
    subtitle: 'Drop chips to connect 4 horizontally, vertically, or diagonally',
    group: 'together',
    supportsRemote: true,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-blue-600 to-cyan-500',
    badgeLabel: '4-in-a-Row',
    scoreLabel: 'Wins'
  },
  {
    id: 'dotsboxes',
    title: 'Dots & Boxes',
    subtitle: 'Connect adjacent dots to claim boxes and earn bonus turns',
    group: 'together',
    supportsRemote: true,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-violet-600 to-fuchsia-500',
    badgeLabel: 'Pen & Paper',
    scoreLabel: 'Wins'
  },
  {
    id: 'memory',
    title: 'Memory Match Duel',
    subtitle: 'Flip retro cards to match pairs and outscore your opponent',
    group: 'together',
    supportsRemote: true,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-amber-500 to-orange-500',
    badgeLabel: '4×4 Match',
    scoreLabel: 'Best'
  },
  {
    id: 'snakesladders',
    title: 'Snakes & Ladders',
    subtitle: 'Roll dice, climb lucky ladders, and dodge sneaky snakes to 100',
    group: 'together',
    supportsRemote: true,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-lime-600 to-emerald-500',
    badgeLabel: 'Board • 2–4P',
    scoreLabel: 'Wins'
  },
  {
    id: 'ludo',
    title: 'Retro Ludo',
    subtitle: 'Roll 6 to enter, capture rivals & race all 4 tokens home',
    group: 'together',
    supportsRemote: true,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-rose-600 to-amber-500',
    badgeLabel: 'Classic • 2–4P',
    scoreLabel: 'Wins'
  },
  {
    id: 'pong',
    title: 'Retro Pong',
    subtitle: 'Arcade paddle rally — solo vs AI or 2-player split-touch',
    group: 'together',
    supportsRemote: false,
    supportsPassPlay: true,
    supportsSoloOrBot: true,
    accentGradient: 'from-cyan-500 to-emerald-500',
    badgeLabel: 'Split Touch 2P',
    scoreLabel: 'Best Rally'
  },
  {
    id: 'snake',
    title: 'Classic Snake',
    subtitle: 'Eat apples, grow longer, and master fast turns with swipe or D-pad',
    group: 'solo',
    supportsRemote: false,
    supportsPassPlay: false,
    supportsSoloOrBot: true,
    accentGradient: 'from-emerald-500 to-green-600',
    badgeLabel: 'Arcade',
    scoreLabel: 'High Score'
  },
  {
    id: 'breakout',
    title: 'Brick Breaker',
    subtitle: 'Smash colorful neon brick rows with smooth touch paddle control',
    group: 'solo',
    supportsRemote: false,
    supportsPassPlay: false,
    supportsSoloOrBot: true,
    accentGradient: 'from-pink-600 to-rose-500',
    badgeLabel: 'Breakout',
    scoreLabel: 'High Score'
  },
  {
    id: '2048',
    title: '2048 Retro',
    subtitle: 'Slide numbered tiles to combine up to 2048 (with Undo)',
    group: 'solo',
    supportsRemote: false,
    supportsPassPlay: false,
    supportsSoloOrBot: true,
    accentGradient: 'from-amber-600 to-yellow-500',
    badgeLabel: 'Puzzle',
    scoreLabel: 'Best Score'
  },
  {
    id: 'tetris',
    title: 'Block Drop',
    subtitle: 'Stack falling blocks, rotate shapes, and clear horizontal lines',
    group: 'solo',
    supportsRemote: false,
    supportsPassPlay: false,
    supportsSoloOrBot: true,
    accentGradient: 'from-indigo-600 to-purple-500',
    badgeLabel: 'Blocks',
    scoreLabel: 'High Score'
  },
  {
    id: 'mazemuncher',
    title: 'Maze Muncher',
    subtitle: 'Gobble every pellet through neon maze corridors & dodge patrol ghosts',
    group: 'solo',
    supportsRemote: false,
    supportsPassPlay: false,
    supportsSoloOrBot: true,
    accentGradient: 'from-yellow-500 to-amber-600',
    badgeLabel: 'Maze Chase',
    scoreLabel: 'High Score'
  },
  {
    id: 'spaceblaster',
    title: 'Space Blaster',
    subtitle: 'Command a neon starfighter & blast incoming alien invader waves',
    group: 'solo',
    supportsRemote: false,
    supportsPassPlay: false,
    supportsSoloOrBot: true,
    accentGradient: 'from-sky-500 to-indigo-600',
    badgeLabel: 'Shooter',
    scoreLabel: 'High Score'
  }
];

function sanitizeKey(email: string): string {
  return (email || 'guest').toLowerCase().trim().replace(/[^a-z0-9_]/g, '_');
}

export function loadGameHighScores(userEmail: string = 'guest'): GameHighScores {
  try {
    const raw = localStorage.getItem(`scorpio_arcade_scores_${sanitizeKey(userEmail)}`);
    return raw ? (JSON.parse(raw) as GameHighScores) : {};
  } catch {
    return {};
  }
}

export function saveGameHighScores(userEmail: string = 'guest', scores: GameHighScores): void {
  try {
    localStorage.setItem(`scorpio_arcade_scores_${sanitizeKey(userEmail)}`, JSON.stringify(scores));
  } catch {}
}

export function loadGameSessions(userEmail: string = 'guest'): RemoteGameSession[] {
  try {
    const raw = localStorage.getItem(`scorpio_arcade_sessions_${sanitizeKey(userEmail)}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGameSessions(userEmail: string = 'guest', sessions: RemoteGameSession[]): void {
  try {
    const sorted = [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    localStorage.setItem(`scorpio_arcade_sessions_${sanitizeKey(userEmail)}`, JSON.stringify(sorted.slice(0, 60)));
  } catch {}
}

export function mergeGameSessions(
  existing: RemoteGameSession[],
  incoming: RemoteGameSession[],
  myEmail: string
): { merged: RemoteGameSession[]; newlyInvited: RemoteGameSession[] } {
  const normalizedMe = normalizeEmail(myEmail);
  const byId = new Map<string, RemoteGameSession>();
  const existingMap = new Map<string, RemoteGameSession>();

  for (const s of existing) {
    byId.set(s.sessionId, s);
    existingMap.set(s.sessionId, s);
  }

  const newlyInvited: RemoteGameSession[] = [];
  for (const s of incoming) {
    const prev = byId.get(s.sessionId);
    if (!prev) {
      byId.set(s.sessionId, s);
      if (
        s.status === 'pending' &&
        normalizeEmail(s.guestEmail) === normalizedMe &&
        normalizeEmail(s.hostEmail) !== normalizedMe
      ) {
        newlyInvited.push(s);
      }
    } else if (
      s.moveCount > prev.moveCount ||
      (s.moveCount === prev.moveCount && s.updatedAt > prev.updatedAt) ||
      (s.status !== 'pending' && prev.status === 'pending')
    ) {
      byId.set(s.sessionId, { ...s, hostPicture: s.hostPicture || prev.hostPicture });
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { merged, newlyInvited };
}

export function pushLocalGameSession(targetEmail: string, session: RemoteGameSession): void {
  const target = normalizeEmail(targetEmail);
  if (!target || target === 'guest') return;
  try {
    const key = `scorpio_arcade_inbox_${sanitizeKey(target)}`;
    const raw = localStorage.getItem(key);
    const list: RemoteGameSession[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((s) => s.sessionId !== session.sessionId);
    filtered.unshift({ ...session, source: 'local' });
    localStorage.setItem(key, JSON.stringify(filtered.slice(0, 40)));
  } catch {}
}

export function loadLocalIncomingGameSessions(myEmail: string): RemoteGameSession[] {
  const me = normalizeEmail(myEmail);
  if (!me || me === 'guest') return [];
  try {
    const raw = localStorage.getItem(`scorpio_arcade_inbox_${sanitizeKey(me)}`);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
