import React, { useEffect, useState } from 'react';
import { Dices, RotateCcw, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { normalizeEmail } from '../../utils/familyMessages';
import { playGameDiceSound, playGameScoreSound, playGameWinSound } from '../../utils/soundEffects';

const LADDERS: Record<number, number> = {
  4: 25,
  13: 46,
  33: 49,
  42: 63,
  50: 69,
  62: 81,
  74: 92
};

const SNAKES: Record<number, number> = {
  27: 5,
  40: 3,
  43: 18,
  54: 31,
  66: 45,
  76: 58,
  89: 53,
  99: 41
};

const PLAYER_COLORS = [
  { bg: 'bg-emerald-500', text: 'text-emerald-300', label: 'P1' },
  { bg: 'bg-amber-400', text: 'text-amber-300', label: 'P2' },
  { bg: 'bg-sky-400', text: 'text-sky-300', label: 'P3' },
  { bg: 'bg-rose-500', text: 'text-rose-300', label: 'P4' }
];

export interface SnakesLaddersState {
  positions: number[]; // 0 = off board before 1, up to 100
  playerCount: number;
  turn: number; // 0..playerCount-1
  lastDice: number | null;
  lastEvent: string;
  winnerIdx: number | null;
}

export function createInitialSnakesState(playerCount: number = 2): SnakesLaddersState {
  return {
    positions: Array(playerCount).fill(0),
    playerCount,
    turn: 0,
    lastDice: null,
    lastEvent: 'Tap Roll Dice to start!',
    winnerIdx: null
  };
}

function squareToCoords(sq: number): { x: number; y: number } {
  const clamped = Math.max(1, Math.min(100, sq));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const colRaw = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? colRaw : 9 - colRaw;
  const rowFromTop = 9 - rowFromBottom;
  return { x: (col + 0.5) * 10, y: (rowFromTop + 0.5) * 10 };
}

function rollStep(state: SnakesLaddersState, dice: number): SnakesLaddersState {
  if (state.winnerIdx !== null) return state;
  const idx = state.turn;
  const current = state.positions[idx];
  const nextPositions = [...state.positions];
  let target = current + dice;
  let event = `${PLAYER_COLORS[idx].label} rolled ${dice}`;

  if (target > 100) {
    target = current;
    event = `${PLAYER_COLORS[idx].label} rolled ${dice} (need ${100 - current})`;
  } else {
    if (LADDERS[target]) {
      const top = LADDERS[target];
      event = `${PLAYER_COLORS[idx].label} rolled ${dice} • Ladder ${target}→${top}!`;
      target = top;
    } else if (SNAKES[target]) {
      const tail = SNAKES[target];
      event = `${PLAYER_COLORS[idx].label} rolled ${dice} • Snake ${target}→${tail}!`;
      target = tail;
    }
    nextPositions[idx] = target;
  }

  const won = target === 100;
  const extraTurn = !won && dice === 6;
  const nextTurn = won ? idx : extraTurn ? idx : (idx + 1) % state.playerCount;
  if (extraTurn) event += ' (Bonus 6!)';

  return {
    ...state,
    positions: nextPositions,
    turn: nextTurn,
    lastDice: dice,
    lastEvent: won ? `${PLAYER_COLORS[idx].label} reached 100 and won!` : event,
    winnerIdx: won ? idx : null
  };
}

interface SnakesLaddersGameProps {
  remoteSession?: RemoteGameSession | null;
}

export const SnakesLaddersGame: React.FC<SnakesLaddersGameProps> = ({ remoteSession }) => {
  const { user } = useAuth();
  const { submitGameMove, recordGameHighScore } = useDatabase();
  const [mode, setMode] = useState<'bot' | 'pass2' | 'pass4'>('bot');
  const [localState, setLocalState] = useState<SnakesLaddersState>(() => createInitialSnakesState(2));
  const [isBusy, setIsBusy] = useState(false);

  const isRemote = Boolean(remoteSession);
  const me = normalizeEmail(user.email);
  const isHost = remoteSession ? normalizeEmail(remoteSession.hostEmail) === me : true;
  const myPlayerIdx = isRemote ? (isHost ? 0 : 1) : 0;

  const state: SnakesLaddersState = (() => {
    if (remoteSession) {
      try {
        return JSON.parse(remoteSession.stateJson) as SnakesLaddersState;
      } catch {
        return createInitialSnakesState(2);
      }
    }
    return localState;
  })();

  const isMyTurn = isRemote
    ? normalizeEmail(remoteSession!.turnEmail) === me && state.winnerIdx === null
    : (mode !== 'bot' || state.turn === 0) && state.winnerIdx === null;

  // Bot auto roll
  useEffect(() => {
    if (isRemote || mode !== 'bot' || state.turn !== 1 || state.winnerIdx !== null) return;
    const t = window.setTimeout(() => {
      const dice = Math.floor(Math.random() * 6) + 1;
      const next = rollStep(state, dice);
      if (next.winnerIdx !== null) playGameWinSound();
      else if (next.lastEvent.includes('Ladder')) playGameScoreSound();
      else playGameDiceSound();
      setLocalState(next);
    }, 650);
    return () => window.clearTimeout(t);
  }, [isRemote, mode, state]);

  const handleRoll = async () => {
    if (!isMyTurn || isBusy || state.winnerIdx !== null) return;
    const dice = Math.floor(Math.random() * 6) + 1;
    const next = rollStep(state, dice);

    if (next.winnerIdx !== null) {
      playGameWinSound();
      if ((isRemote && next.winnerIdx === myPlayerIdx) || (!isRemote && mode === 'bot' && next.winnerIdx === 0)) {
        recordGameHighScore('snakesladders', 1, 'increment');
      }
    } else if (next.lastEvent.includes('Ladder')) {
      playGameScoreSound();
    } else {
      playGameDiceSound();
    }

    if (remoteSession) {
      setIsBusy(true);
      try {
        const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
        const nextTurnEmail = next.turn === myPlayerIdx ? me : opp;
        const winnerEmail =
          next.winnerIdx === 0
            ? remoteSession.hostEmail
            : next.winnerIdx === 1
            ? remoteSession.guestEmail
            : undefined;
        await submitGameMove(
          remoteSession.sessionId,
          JSON.stringify(next),
          nextTurnEmail,
          next.winnerIdx !== null ? 'finished' : 'active',
          winnerEmail
        );
      } finally {
        setIsBusy(false);
      }
    } else {
      setLocalState(next);
    }
  };

  // Build visual 10x10 rows (rowFromTop 0..9)
  const gridCells: number[] = [];
  for (let rowFromTop = 0; rowFromTop < 10; rowFromTop++) {
    const rowFromBottom = 9 - rowFromTop;
    for (let c = 0; c < 10; c++) {
      const num =
        rowFromBottom % 2 === 0
          ? rowFromBottom * 10 + c + 1
          : rowFromBottom * 10 + (9 - c) + 1;
      gridCells.push(num);
    }
  }

  return (
    <div className="space-y-3">
      {!isRemote && (
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800">
          {[
            { id: 'bot', label: 'vs Bot', count: 2 },
            { id: 'pass2', label: '2P Local', count: 2 },
            { id: 'pass4', label: '4P Local', count: 4 }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setMode(opt.id as 'bot' | 'pass2' | 'pass4');
                setLocalState(createInitialSnakesState(opt.count));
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

      {/* Status + Player Tokens Strip */}
      <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {state.positions.map((pos, i) => (
              <span
                key={i}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 ${
                  state.turn === i && state.winnerIdx === null ? 'ring-1 ring-emerald-400' : ''
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${PLAYER_COLORS[i].bg}`} />
                {PLAYER_COLORS[i].label}: {pos}
              </span>
            ))}
          </div>
          {state.winnerIdx !== null && (
            <span className="inline-flex items-center gap-1 font-bold text-amber-300">
              <Trophy className="w-3.5 h-3.5" /> {PLAYER_COLORS[state.winnerIdx].label} Won!
            </span>
          )}
        </div>
        <p className="text-[11px] text-emerald-300 font-medium">{state.lastEvent}</p>
      </div>

      {/* 10x10 Board with SVG Snakes & Ladders Overlay */}
      <div className="relative mx-auto w-full max-w-[345px] aspect-square rounded-2xl overflow-hidden border-2 border-slate-700 bg-slate-900">
        <div className="grid grid-cols-10 grid-rows-10 w-full h-full">
          {gridCells.map((num, idx) => {
            const hasLadder = Boolean(LADDERS[num]);
            const hasSnake = Boolean(SNAKES[num]);
            const playersHere = state.positions
              .map((p, i) => (p === num ? i : -1))
              .filter((i) => i !== -1);

            return (
              <div
                key={num}
                className={`relative border-[0.5px] border-slate-800/70 flex items-center justify-center text-[9px] font-bold ${
                  hasLadder
                    ? 'bg-emerald-950/60 text-emerald-300'
                    : hasSnake
                    ? 'bg-rose-950/60 text-rose-300'
                    : idx % 2 === 0
                    ? 'bg-slate-900/90 text-slate-400'
                    : 'bg-slate-800/45 text-slate-500'
                }`}
              >
                <span>{num}</span>
                {playersHere.length > 0 && (
                  <div className="absolute inset-0 flex items-center justify-center gap-0.5 pointer-events-none z-20">
                    {playersHere.map((pi) => (
                      <span
                        key={pi}
                        className={`w-3 h-3 rounded-full ${PLAYER_COLORS[pi].bg} border border-white shadow`}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* SVG Lines for Ladders & Snakes */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none z-10 opacity-75">
          {Object.entries(LADDERS).map(([fromStr, to]) => {
            const a = squareToCoords(Number(fromStr));
            const b = squareToCoords(to);
            return (
              <line
                key={`L-${fromStr}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#10b981"
                strokeWidth="1.6"
                strokeDasharray="2 1.2"
                strokeLinecap="round"
              />
            );
          })}
          {Object.entries(SNAKES).map(([fromStr, to]) => {
            const a = squareToCoords(Number(fromStr));
            const b = squareToCoords(to);
            const mx = (a.x + b.x) / 2 + (a.x > b.x ? 5 : -5);
            const my = (a.y + b.y) / 2;
            return (
              <path
                key={`S-${fromStr}`}
                d={`M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      </div>

      {/* Dice & Reset Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleRoll}
          disabled={!isMyTurn || isBusy || state.winnerIdx !== null}
          className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition"
        >
          <Dices className="w-5 h-5" />
          {state.winnerIdx !== null
            ? 'Game Over'
            : !isMyTurn
            ? isRemote
              ? 'Waiting Opponent...'
              : 'Bot Rolling...'
            : `Roll Dice${state.lastDice ? ` (Last: ${state.lastDice})` : ''}`}
        </button>

        {!isRemote && (
          <button
            type="button"
            onClick={() => setLocalState(createInitialSnakesState(mode === 'pass4' ? 4 : 2))}
            className="min-h-[46px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
          >
            <RotateCcw className="w-4 h-4" />
            New
          </button>
        )}
      </div>
    </div>
  );
};
