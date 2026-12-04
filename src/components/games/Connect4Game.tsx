import React, { useEffect, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDatabase } from '../../context/DatabaseContext';
import type { RemoteGameSession } from '../../types';
import { normalizeEmail } from '../../utils/familyMessages';
import { playGameMoveSound, playGameWinSound } from '../../utils/soundEffects';

const ROWS = 6;
const COLS = 7;

export interface Connect4State {
  grid: (0 | 1 | 2)[]; // 6 * 7
  turn: 1 | 2;
  winner: 0 | 1 | 2 | 'draw';
  winCells: number[];
}

export function createInitialConnect4State(): Connect4State {
  return {
    grid: Array(ROWS * COLS).fill(0),
    turn: 1,
    winner: 0,
    winCells: []
  };
}

function checkConnect4Win(grid: (0 | 1 | 2)[]): { winner: 0 | 1 | 2 | 'draw'; cells: number[] } {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = grid[r * COLS + c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        const line = [r * COLS + c];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
          if (grid[nr * COLS + nc] !== p) break;
          line.push(nr * COLS + nc);
        }
        if (line.length === 4) return { winner: p, cells: line };
      }
    }
  }
  if (grid.every((c) => c !== 0)) return { winner: 'draw', cells: [] };
  return { winner: 0, cells: [] };
}

function dropChip(state: Connect4State, col: number): Connect4State | null {
  if (state.winner !== 0) return null;
  for (let r = ROWS - 1; r >= 0; r--) {
    const idx = r * COLS + col;
    if (state.grid[idx] === 0) {
      const nextGrid = [...state.grid] as (0 | 1 | 2)[];
      nextGrid[idx] = state.turn;
      const evalRes = checkConnect4Win(nextGrid);
      return {
        grid: nextGrid,
        turn: state.turn === 1 ? 2 : 1,
        winner: evalRes.winner,
        winCells: evalRes.cells
      };
    }
  }
  return null;
}

function pickBotConnect4Col(state: Connect4State): number {
  const validCols: number[] = [];
  for (let c = 0; c < COLS; c++) {
    if (state.grid[c] === 0) validCols.push(c);
  }
  // 1. Win immediately
  for (const c of validCols) {
    const test = dropChip(state, c);
    if (test?.winner === 2) return c;
  }
  // 2. Block player win
  const simPlayer: Connect4State = { ...state, turn: 1 };
  for (const c of validCols) {
    const test = dropChip(simPlayer, c);
    if (test?.winner === 1) return c;
  }
  // 3. Prefer center
  const centerBias = [3, 2, 4, 1, 5, 0, 6];
  const ordered = centerBias.filter((c) => validCols.includes(c));
  return ordered[0] ?? validCols[0];
}

interface Connect4GameProps {
  remoteSession?: RemoteGameSession | null;
}

export const Connect4Game: React.FC<Connect4GameProps> = ({ remoteSession }) => {
  const { user } = useAuth();
  const { submitGameMove, recordGameHighScore } = useDatabase();
  const [mode, setMode] = useState<'bot' | 'pass'>('bot');
  const [localState, setLocalState] = useState<Connect4State>(createInitialConnect4State);
  const [isBusy, setIsBusy] = useState(false);

  const isRemote = Boolean(remoteSession);
  const me = normalizeEmail(user.email);
  const isHost = remoteSession ? normalizeEmail(remoteSession.hostEmail) === me : true;
  const myChip: 1 | 2 = isRemote ? (isHost ? 1 : 2) : 1;

  const state: Connect4State = (() => {
    if (remoteSession) {
      try {
        return JSON.parse(remoteSession.stateJson) as Connect4State;
      } catch {
        return createInitialConnect4State();
      }
    }
    return localState;
  })();

  const isMyTurn = isRemote
    ? normalizeEmail(remoteSession!.turnEmail) === me && state.winner === 0
    : (mode === 'pass' || state.turn === 1) && state.winner === 0;

  useEffect(() => {
    if (isRemote || mode !== 'bot' || state.turn !== 2 || state.winner !== 0) return;
    const t = window.setTimeout(() => {
      const col = pickBotConnect4Col(state);
      const next = dropChip(state, col);
      if (next) {
        if (next.winner === 2 || next.winner === 1) playGameWinSound();
        else playGameMoveSound();
        setLocalState(next);
      }
    }, 420);
    return () => window.clearTimeout(t);
  }, [isRemote, mode, state]);

  const handleColTap = async (col: number) => {
    if (!isMyTurn || isBusy) return;
    const next = dropChip(state, col);
    if (!next) return;

    if (next.winner !== 0) {
      playGameWinSound();
      if ((isRemote && next.winner === myChip) || (!isRemote && mode === 'bot' && next.winner === 1)) {
        recordGameHighScore('connect4', 1, 'increment');
      }
    } else {
      playGameMoveSound();
    }

    if (remoteSession) {
      setIsBusy(true);
      try {
        const opp = isHost ? remoteSession.guestEmail : remoteSession.hostEmail;
        const winnerEmail =
          next.winner === 1
            ? remoteSession.hostEmail
            : next.winner === 2
            ? remoteSession.guestEmail
            : undefined;
        await submitGameMove(
          remoteSession.sessionId,
          JSON.stringify(next),
          opp,
          next.winner !== 0 ? 'finished' : 'active',
          winnerEmail
        );
      } finally {
        setIsBusy(false);
      }
    } else {
      setLocalState(next);
    }
  };

  return (
    <div className="space-y-3">
      {!isRemote && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('bot');
              setLocalState(createInitialConnect4State());
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition ${
              mode === 'bot' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Solo vs Bot
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pass');
              setLocalState(createInitialConnect4State());
            }}
            className={`py-1.5 rounded-lg text-xs font-bold transition ${
              mode === 'pass' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            2P Pass &amp; Play
          </button>
        </div>
      )}

      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="flex items-center gap-1.5 font-bold">
          <span className="w-3.5 h-3.5 rounded-full bg-rose-500 inline-block" /> Red (P1)
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-600/20 text-emerald-300 font-bold text-[11px] flex items-center gap-1">
          {state.winner === 'draw' ? (
            'Draw Match'
          ) : state.winner !== 0 ? (
            <>
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              {state.winner === 1 ? 'Red Wins!' : 'Amber Wins!'}
            </>
          ) : isRemote ? (
            isMyTurn ? `Your Turn (${myChip === 1 ? 'Red' : 'Amber'})` : 'Waiting Opponent'
          ) : state.turn === 1 ? (
            'Red Turn'
          ) : mode === 'bot' ? (
            'Bot Thinking...'
          ) : (
            'Amber Turn'
          )}
        </span>
        <span className="flex items-center gap-1.5 font-bold">
          Amber (P2) <span className="w-3.5 h-3.5 rounded-full bg-amber-400 inline-block" />
        </span>
      </div>

      {/* 7x6 Board */}
      <div className="mx-auto w-full max-w-[350px] p-2.5 rounded-2xl bg-blue-700 dark:bg-blue-900 border-2 border-blue-500/60 shadow-xl">
        <div className="grid grid-cols-7 gap-1.5">
          {state.grid.map((cell, idx) => {
            const col = idx % COLS;
            const isWin = state.winCells.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleColTap(col)}
                disabled={!isMyTurn || isBusy || state.winner !== 0}
                className={`aspect-square rounded-full transition flex items-center justify-center ${
                  cell === 1
                    ? 'bg-rose-500 shadow-inner'
                    : cell === 2
                    ? 'bg-amber-400 shadow-inner'
                    : 'bg-slate-950/90 hover:bg-slate-900'
                } ${isWin ? 'ring-3 ring-white scale-105' : ''}`}
                aria-label={`Drop in column ${col + 1}`}
              />
            );
          })}
        </div>
      </div>

      {!isRemote && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setLocalState(createInitialConnect4State())}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            New Match
          </button>
        </div>
      )}
    </div>
  );
};
