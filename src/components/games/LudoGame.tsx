import React, { useEffect, useState } from 'react';
import { Dices, RotateCcw, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { normalizeEmail } from '../../utils/familyMessages';
import {
  playGameMoveSound,
  playGameScoreSound,
  playGameWinSound,
  playLudoDiceRollSound,
  playLudoHomeCelebrationSound,
  playLudoSixSound,
  playLudoStepSound
} from '../../utils/soundEffects';

// Classic 52-step shared ring coordinates on a 15x15 Ludo grid (row, col)
const TRACK_COORDS: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0]
];

const HOME_PATHS: Record<number, [number, number][]> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Red (Top-Left)
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Green (Top-Right)
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Yellow (Bottom-Right)
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] // Blue (Bottom-Left)
};

const START_TRACK_INDEX = [0, 13, 26, 39];
const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const YARD_SLOTS: Record<number, [number, number][]> = {
  0: [[2, 2], [2, 3], [3, 2], [3, 3]],
  1: [[2, 11], [2, 12], [3, 11], [3, 12]],
  2: [[11, 11], [11, 12], [12, 11], [12, 12]],
  3: [[11, 2], [11, 3], [12, 2], [12, 3]]
};

const PLAYER_META = [
  { name: 'Red', dot: 'bg-rose-500 border-white', tint: 'text-rose-400' },
  { name: 'Green', dot: 'bg-emerald-500 border-white', tint: 'text-emerald-400' },
  { name: 'Yellow', dot: 'bg-amber-400 border-slate-900', tint: 'text-amber-300' },
  { name: 'Blue', dot: 'bg-sky-500 border-white', tint: 'text-sky-400' }
];

// Token progress: -1 = in yard, 0..50 = outer track steps from player start, 51..55 = home stretch, 56 = finished home!
export interface LudoState {
  activePlayers: number[]; // e.g. [0, 2] for 2P Red vs Yellow, [0,1,2,3] for 4P
  tokens: Record<number, number[]>; // playerId -> 4 token progress values
  turnPos: number; // index inside activePlayers
  dice: number | null;
  phase: 'roll' | 'move';
  lastNote: string;
  winner: number | null;
}

export function createInitialLudoState(playerIds: number[] = [0, 2]): LudoState {
  const tokens: Record<number, number[]> = {};
  for (const pid of playerIds) {
    tokens[pid] = [-1, -1, -1, -1];
  }
  return {
    activePlayers: playerIds,
    tokens,
    turnPos: 0,
    dice: null,
    phase: 'roll',
    lastNote: `${PLAYER_META[playerIds[0]].name} — Roll dice to begin`,
    winner: null
  };
}

function getTrackIndex(pid: number, progress: number): number | null {
  if (progress < 0 || progress > 50) return null;
  return (START_TRACK_INDEX[pid] + progress) % 52;
}

function getTokenGridCoord(pid: number, tokenIdx: number, progress: number): [number, number] {
  if (progress < 0) return YARD_SLOTS[pid][tokenIdx];
  if (progress <= 50) return TRACK_COORDS[getTrackIndex(pid, progress)!];
  if (progress <= 55) return HOME_PATHS[pid][progress - 51];
  // Center finished spot
  const offsets: Record<number, [number, number]> = {
    0: [7, 6],
    1: [6, 7],
    2: [7, 8],
    3: [8, 7]
  };
  return offsets[pid] || [7, 7];
}

function getMovableTokenIndices(state: LudoState): number[] {
  if (state.phase !== 'move' || state.dice === null) return [];
  const pid = state.activePlayers[state.turnPos];
  const dice = state.dice;
  const list = state.tokens[pid] || [];
  const legal: number[] = [];
  list.forEach((prog, idx) => {
    if (prog === -1 && dice === 6) legal.push(idx);
    else if (prog >= 0 && prog + dice <= 56) legal.push(idx);
  });
  return legal;
}

function applyLudoRoll(state: LudoState, dice: number): LudoState {
  const pid = state.activePlayers[state.turnPos];
  const rolled: LudoState = { ...state, dice, phase: 'move' };
  const legal = getMovableTokenIndices(rolled);
  if (legal.length === 0) {
    const nextPos = (state.turnPos + 1) % state.activePlayers.length;
    return {
      ...state,
      dice,
      phase: 'roll',
      turnPos: nextPos,
      lastNote: `${PLAYER_META[pid].name} rolled ${dice} (no legal move)`
    };
  }
  if (legal.length === 1) {
    return applyLudoTokenMove(rolled, legal[0]);
  }
  return {
    ...rolled,
    lastNote: `${PLAYER_META[pid].name} rolled ${dice} — tap a highlighted token`
  };
}

function applyLudoTokenMove(state: LudoState, tokenIdx: number): LudoState {
  if (state.dice === null || state.phase !== 'move') return state;
  const pid = state.activePlayers[state.turnPos];
  const dice = state.dice;
  const curProg = state.tokens[pid][tokenIdx];

  let nextProg = curProg;
  if (curProg === -1 && dice === 6) nextProg = 0;
  else if (curProg >= 0 && curProg + dice <= 56) nextProg = curProg + dice;
  else return state;

  const nextTokens: Record<number, number[]> = {};
  for (const k of state.activePlayers) {
    nextTokens[k] = [...state.tokens[k]];
  }
  nextTokens[pid][tokenIdx] = nextProg;

  // Capture check on outer track non-safe squares
  let captured = false;
  const landTrackIdx = getTrackIndex(pid, nextProg);
  if (landTrackIdx !== null && !SAFE_TRACK_INDICES.has(landTrackIdx)) {
    for (const otherPid of state.activePlayers) {
      if (otherPid === pid) continue;
      nextTokens[otherPid] = nextTokens[otherPid].map((opProg) => {
        const opTrack = getTrackIndex(otherPid, opProg);
        if (opTrack === landTrackIdx) {
          captured = true;
          return -1;
        }
        return opProg;
      });
    }
  }

  const reachedHome = nextProg === 56;
  const won = nextTokens[pid].every((p) => p === 56);
  const bonusTurn = !won && (dice === 6 || captured || reachedHome);
  const nextTurnPos = won ? state.turnPos : bonusTurn ? state.turnPos : (state.turnPos + 1) % state.activePlayers.length;

  let note = `${PLAYER_META[pid].name} rolled ${dice}`;
  if (captured) note += ' • Captured rival!';
  else if (reachedHome) note += ' • Token Home!';
  else if (bonusTurn) note += ' • Bonus Turn!';
  if (won) note = `${PLAYER_META[pid].name} won the match!`;

  return {
    ...state,
    tokens: nextTokens,
    turnPos: nextTurnPos,
    phase: 'roll',
    lastNote: note,
    winner: won ? pid : null
  };
}

interface LudoGameProps {
  remoteSession?: RemoteGameSession | null;
}

const PIP_POSITIONS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]]
};

const DiceFace: React.FC<{ value: number | null; rolling?: boolean }> = ({ value, rolling }) => {
  const pips = value ? PIP_POSITIONS[value] ?? [] : [];
  return (
    <div
      className={`relative w-11 h-11 rounded-xl bg-gradient-to-br from-white via-slate-100 to-slate-300 border-2 border-slate-400 shadow-[0_3px_0_#64748b,0_6px_12px_rgba(0,0,0,0.4)] flex items-center justify-center transition-transform ${
        rolling ? 'animate-spin scale-110' : ''
      }`}
    >
      {value ? (
        <svg viewBox="0 0 100 100" className="w-9 h-9">
          {pips.map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="10"
              fill={value === 6 ? '#e11d48' : '#0f172a'}
            />
          ))}
        </svg>
      ) : (
        <Dices className="w-5 h-5 text-slate-600" />
      )}
    </div>
  );
};

export const LudoGame: React.FC<LudoGameProps> = ({ remoteSession }) => {
  const { user } = useAuth();
  const { submitGameMove, recordGameHighScore } = useDatabase();
  const [mode, setMode] = useState<'bot' | 'pass2' | 'pass4'>('bot');
  const [localState, setLocalState] = useState<LudoState>(() => createInitialLudoState([0, 2]));
  const [isBusy, setIsBusy] = useState(false);
  const [isRolling, setIsRolling] = useState(false);
  const [isStepping, setIsStepping] = useState(false);
  const [homeCelebration, setHomeCelebration] = useState<string | null>(null);

  const isRemote = Boolean(remoteSession);
  const me = normalizeEmail(user.email);
  const isHost = remoteSession ? normalizeEmail(remoteSession.hostEmail) === me : true;
  const myPid = isRemote ? (isHost ? 0 : 2) : 0;

  const state: LudoState = (() => {
    if (remoteSession) {
      try {
        return JSON.parse(remoteSession.stateJson) as LudoState;
      } catch {
        return createInitialLudoState([0, 2]);
      }
    }
    return localState;
  })();

  const activePid = state.activePlayers[state.turnPos];
  const isMyTurn = isRemote
    ? normalizeEmail(remoteSession!.turnEmail) === me && state.winner === null
    : (mode !== 'bot' || activePid === 0) && state.winner === null;

  // Bot turn (both roll and best move choice)
  useEffect(() => {
    if (isRemote || mode !== 'bot' || activePid !== 2 || state.winner !== null) return;
    const t = window.setTimeout(() => {
      if (state.phase === 'roll') {
        const dice = Math.floor(Math.random() * 6) + 1;
        playLudoDiceRollSound();
        if (dice === 6) {
          window.setTimeout(() => playLudoSixSound(), 180);
        }
        const rolled = applyLudoRoll(state, dice);
        setLocalState(rolled);
      } else {
        const legal = getMovableTokenIndices(state);
        if (legal.length > 0) {
          // Prefer furthest/entering token
          const best = [...legal].sort((a, b) => state.tokens[2][b] - state.tokens[2][a])[0];
          const moved = applyLudoTokenMove(state, best);
          if (moved.winner !== null) playGameWinSound();
          else playGameMoveSound();
          setLocalState(moved);
        }
      }
    }, 550);
    return () => window.clearTimeout(t);
  }, [isRemote, mode, activePid, state]);

  const syncRemoteIfNeeded = async (next: LudoState) => {
    if (next.winner !== null) {
      playGameWinSound();
      if ((isRemote && next.winner === myPid) || (!isRemote && mode === 'bot' && next.winner === 0)) {
        recordGameHighScore('ludo', 1, 'increment');
      }
    } else if (next.lastNote.includes('Captured') || next.lastNote.includes('Home')) {
      playGameScoreSound();
    }

    if (remoteSession) {
      setIsBusy(true);
      try {
        const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
        const nextPid = next.activePlayers[next.turnPos];
        const nextTurnEmail = nextPid === myPid ? me : opp;
        const winnerEmail =
          next.winner === 0
            ? remoteSession.hostEmail
            : next.winner === 2
            ? remoteSession.guestEmail
            : undefined;
        await submitGameMove(
          remoteSession.sessionId,
          JSON.stringify(next),
          nextTurnEmail,
          next.winner !== null ? 'finished' : 'active',
          winnerEmail
        );
      } finally {
        setIsBusy(false);
      }
    } else {
      setLocalState(next);
    }
  };

  const handleRollClick = () => {
    if (!isMyTurn || isBusy || state.phase !== 'roll' || state.winner !== null) return;
    const dice = Math.floor(Math.random() * 6) + 1;
    playLudoDiceRollSound();
    if (dice === 6) {
      window.setTimeout(() => playLudoSixSound(), 180);
    }
    const next = applyLudoRoll(state, dice);
    syncRemoteIfNeeded(next);
  };

  const handleTokenTap = (tokenIdx: number) => {
    if (!isMyTurn || isBusy || state.phase !== 'move') return;
    const legal = getMovableTokenIndices(state);
    if (!legal.includes(tokenIdx)) return;
    playGameMoveSound();
    const next = applyLudoTokenMove(state, tokenIdx);
    syncRemoteIfNeeded(next);
  };

  const legalMoves = isMyTurn ? getMovableTokenIndices(state) : [];

  // Map grid cell tokens for crisp rendering
  const tokensAtCell = new Map<string, { pid: number; tokenIdx: number }[]>();
  for (const pid of state.activePlayers) {
    (state.tokens[pid] || []).forEach((prog, tidx) => {
      const [r, c] = getTokenGridCoord(pid, tidx, prog);
      const key = `${r}-${c}`;
      const arr = tokensAtCell.get(key) || [];
      arr.push({ pid, tokenIdx: tidx });
      tokensAtCell.set(key, arr);
    });
  }

  const getCellStyle = (r: number, c: number): string => {
    // Corner yards
    if (r < 6 && c < 6) return 'bg-rose-600/85 border-rose-500/40';
    if (r < 6 && c > 8) return 'bg-emerald-600/85 border-emerald-500/40';
    if (r > 8 && c > 8) return 'bg-amber-500/85 border-amber-400/40';
    if (r > 8 && c < 6) return 'bg-sky-600/85 border-sky-500/40';
    // Center goal 3x3
    if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return 'bg-slate-800 border-slate-600';
    // Home stretches & start tiles
    if (r === 7 && c >= 1 && c <= 5) return 'bg-rose-500/45 border-rose-400/50';
    if (c === 7 && r >= 1 && r <= 5) return 'bg-emerald-500/45 border-emerald-400/50';
    if (r === 7 && c >= 9 && c <= 13) return 'bg-amber-400/45 border-amber-300/50';
    if (c === 7 && r >= 9 && r <= 13) return 'bg-sky-500/45 border-sky-400/50';
    if (r === 6 && c === 1) return 'bg-rose-500/50 border-rose-300';
    if (r === 1 && c === 8) return 'bg-emerald-500/50 border-emerald-300';
    if (r === 8 && c === 13) return 'bg-amber-400/50 border-amber-200';
    if (r === 13 && c === 6) return 'bg-sky-500/50 border-sky-300';
    return 'bg-slate-900 border-slate-700/80';
  };

  return (
    <div className="space-y-3">
      {!isRemote && (
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
          {[
            { id: 'bot', label: 'vs Bot', players: [0, 2] },
            { id: 'pass2', label: '2P Local', players: [0, 2] },
            { id: 'pass4', label: '4P Local', players: [0, 1, 2, 3] }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setMode(opt.id as 'bot' | 'pass2' | 'pass4');
                setLocalState(createInitialLudoState(opt.players));
              }}
              className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                mode === opt.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <p className={`font-bold ${PLAYER_META[activePid].tint}`}>
            {state.winner !== null ? (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Trophy className="w-3.5 h-3.5" /> {PLAYER_META[state.winner].name} Wins!
              </span>
            ) : isRemote ? (
              isMyTurn ? `Your Turn (${PLAYER_META[myPid].name})` : 'Opponent Turn'
            ) : (
              `${PLAYER_META[activePid].name}'s Turn`
            )}
          </p>
          <p className="text-[11px] text-slate-400 truncate">{state.lastNote}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isMyTurn || isBusy || isStepping || state.phase !== 'roll' || state.winner !== null) return;
            setIsRolling(true);
            window.setTimeout(() => setIsRolling(false), 320);
            handleRollClick();
          }}
          disabled={!isMyTurn || isBusy || isStepping || state.phase !== 'roll' || state.winner !== null}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-2xl bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs shadow-lg active:scale-95 transition shrink-0"
        >
          <DiceFace value={state.dice} rolling={isRolling} />
          <span>{state.phase === 'move' ? 'Move' : 'Roll'}</span>
        </button>
      </div>

      {homeCelebration && (
        <div className="mx-auto px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-500 via-rose-500 to-emerald-500 text-white font-black text-xs shadow-lg animate-bounce text-center">
          🎉 {homeCelebration} 🎉
        </div>
      )}

      {/* 15x15 Retro Ludo Grid */}
      <div className="mx-auto w-full max-w-[345px] aspect-square rounded-2xl overflow-hidden border-2 border-slate-700 bg-slate-950 grid grid-cols-15 grid-rows-15"
        style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))', gridTemplateRows: 'repeat(15, minmax(0, 1fr))' }}
      >
        {Array.from({ length: 15 * 15 }).map((_, i) => {
          const r = Math.floor(i / 15);
          const c = i % 15;
          const cellTokens = tokensAtCell.get(`${r}-${c}`) || [];
          const trackIdx = TRACK_COORDS.findIndex(([tr, tc]) => tr === r && tc === c);
          const isStarSafe = trackIdx !== -1 && SAFE_TRACK_INDICES.has(trackIdx);

          return (
            <div
              key={i}
              className={`relative border-[0.5px] flex items-center justify-center ${getCellStyle(r, c)}`}
            >
              {isStarSafe && cellTokens.length === 0 && (
                <span className="text-[8px] text-slate-300/70">★</span>
              )}
              {cellTokens.length > 0 && (
                <div className="absolute inset-0 flex items-center justify-center">
                  {cellTokens.slice(0, 2).map((tk, k) => {
                    const isSelectable =
                      tk.pid === activePid && legalMoves.includes(tk.tokenIdx);
                    return (
                      <button
                        key={`${tk.pid}-${tk.tokenIdx}`}
                        type="button"
                        onPointerDown={(e) => {
                          if (!isSelectable || isStepping) return;
                          e.preventDefault();
                          const curProg = state.tokens[tk.pid][tk.tokenIdx];
                          const dice = state.dice ?? 0;
                          if (!isRemote && curProg >= 0 && dice > 1) {
                            setIsStepping(true);
                            let step = 1;
                            const stepTimer = window.setInterval(() => {
                              playLudoStepSound(step);
                              setLocalState((prev) => {
                                const nextTokens = {
                                  ...prev.tokens,
                                  [tk.pid]: [...prev.tokens[tk.pid]]
                                };
                                nextTokens[tk.pid][tk.tokenIdx] = curProg + step;
                                return { ...prev, tokens: nextTokens };
                              });
                              step += 1;
                              if (step > dice) {
                                window.clearInterval(stepTimer);
                                setIsStepping(false);
                                handleTokenTap(tk.tokenIdx);
                                if (curProg + dice === 56) {
                                  playLudoHomeCelebrationSound();
                                  setHomeCelebration(`${PLAYER_META[tk.pid].name} reached Home!`);
                                  window.setTimeout(() => setHomeCelebration(null), 1800);
                                }
                              }
                            }, 125);
                          } else {
                            playLudoStepSound(0);
                            handleTokenTap(tk.tokenIdx);
                            if (curProg + dice === 56) {
                              playLudoHomeCelebrationSound();
                              setHomeCelebration(`${PLAYER_META[tk.pid].name} reached Home!`);
                              window.setTimeout(() => setHomeCelebration(null), 1800);
                            }
                          }
                        }}
                        disabled={!isSelectable || isStepping}
                        className={`w-[86%] h-[86%] rounded-full border-2 shadow-md transition touch-manipulation ${
                          PLAYER_META[tk.pid].dot
                        } ${k > 0 ? '-ml-1.5' : ''} ${
                          isSelectable ? 'ring-2 ring-white scale-115 animate-pulse cursor-pointer z-30' : 'z-10'
                        }`}
                        aria-label={`${PLAYER_META[tk.pid].name} token ${tk.tokenIdx + 1}`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!isRemote && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setLocalState(createInitialLudoState(mode === 'pass4' ? [0, 1, 2, 3] : [0, 2]))}
            className="min-h-[38px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      )}
    </div>
  );
};
