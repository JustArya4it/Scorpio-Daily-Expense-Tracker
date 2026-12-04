import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  playGameMoveSound,
  playGameOverSound,
  playGameScoreSound,
  playGameWinSound
} from '../../utils/soundEffects';

type Grid = number[][];

const SIZE = 4;

const TILE_STYLE: Record<number, string> = {
  0: 'bg-slate-800/70 text-transparent',
  2: 'bg-amber-100 text-slate-900',
  4: 'bg-amber-200 text-slate-900',
  8: 'bg-orange-400 text-white',
  16: 'bg-orange-500 text-white',
  32: 'bg-rose-500 text-white',
  64: 'bg-rose-600 text-white',
  128: 'bg-yellow-400 text-slate-950 shadow-inner',
  256: 'bg-yellow-500 text-slate-950 shadow-inner',
  512: 'bg-emerald-500 text-white',
  1024: 'bg-cyan-500 text-white',
  2048: 'bg-violet-500 text-white ring-2 ring-amber-300'
};

function emptyGrid(): Grid {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneGrid(grid: Grid): Grid {
  return grid.map((r) => [...r]);
}

function addRandomTile(grid: Grid): Grid {
  const next = cloneGrid(grid);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  next[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function createInitial2048(): Grid {
  return addRandomTile(addRandomTile(emptyGrid()));
}

function slideRowLeft(row: number[]): { next: number[]; gained: number; changed: boolean } {
  const compact = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i++) {
    if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
      const merged = compact[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(compact[i]);
    }
  }
  while (out.length < SIZE) out.push(0);
  const changed = out.some((v, idx) => v !== row[idx]);
  return { next: out, gained, changed };
}

function rotateCW(grid: Grid): Grid {
  const next = emptyGrid();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      next[c][SIZE - 1 - r] = grid[r][c];
    }
  }
  return next;
}

function hasAnyMove(grid: Grid): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = grid[r][c];
      if (v === 0) return true;
      if (r + 1 < SIZE && grid[r + 1][c] === v) return true;
      if (c + 1 < SIZE && grid[r][c + 1] === v) return true;
    }
  }
  return false;
}

export const Game2048: React.FC = () => {
  const { gameHighScores, recordGameHighScore } = useDatabase();
  const [grid, setGrid] = useState<Grid>(createInitial2048);
  const [score, setScore] = useState(0);
  const [prevSnapshot, setPrevSnapshot] = useState<{ grid: Grid; score: number } | null>(null);
  const [wonShown, setWonShown] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const move = useCallback(
    (dir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN') => {
      if (gameOver) return;
      const rotations = dir === 'LEFT' ? 0 : dir === 'DOWN' ? 1 : dir === 'RIGHT' ? 2 : 3;
      let work = cloneGrid(grid);
      for (let i = 0; i < rotations; i++) work = rotateCW(work);

      let totalGained = 0;
      let anyChanged = false;
      const slid = work.map((row) => {
        const res = slideRowLeft(row);
        totalGained += res.gained;
        if (res.changed) anyChanged = true;
        return res.next;
      });

      if (!anyChanged) return;

      for (let i = 0; i < (4 - rotations) % 4; i++) {
        work = rotateCW(i === 0 ? slid : work);
      }
      const unrotated = rotations === 0 ? slid : work;
      const withTile = addRandomTile(unrotated);
      const nextScore = score + totalGained;

      setPrevSnapshot({ grid, score });
      setGrid(withTile);
      setScore(nextScore);
      recordGameHighScore('2048', nextScore, 'max');

      const reached2048 = !wonShown && withTile.some((r) => r.some((v) => v >= 2048));
      if (reached2048) {
        setWonShown(true);
        playGameWinSound();
      } else if (totalGained > 0) {
        playGameScoreSound();
      } else {
        playGameMoveSound();
      }

      if (!hasAnyMove(withTile)) {
        setGameOver(true);
        playGameOverSound();
      }
    },
    [grid, score, gameOver, wonShown, recordGameHighScore]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        move('LEFT');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        move('RIGHT');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        move('UP');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        move('DOWN');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const handleRestart = () => {
    setGrid(createInitial2048());
    setScore(0);
    setPrevSnapshot(null);
    setWonShown(false);
    setGameOver(false);
  };

  const handleUndo = () => {
    if (!prevSnapshot) return;
    setGrid(prevSnapshot.grid);
    setScore(prevSnapshot.score);
    setPrevSnapshot(null);
    setGameOver(false);
  };

  const best = Math.max(score, gameHighScores['2048'] ?? 0);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-amber-400">Score: {score}</span>
        {wonShown && !gameOver && (
          <span className="px-2 py-0.5 rounded-full bg-violet-600/30 text-violet-200 font-bold text-[11px]">
            2048 Reached!
          </span>
        )}
        <span className="font-bold text-emerald-300 flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5 text-amber-400" /> Best: {best}
        </span>
      </div>

      {/* 4x4 Tile Board */}
      <div
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'RIGHT' : 'LEFT');
          else move(dy > 0 ? 'DOWN' : 'UP');
        }}
        className="relative mx-auto w-full max-w-[300px] aspect-square p-2.5 rounded-2xl bg-slate-900 border-2 border-amber-500/40 grid grid-cols-4 gap-2 touch-none"
      >
        {grid.flat().map((val, idx) => (
          <div
            key={idx}
            className={`rounded-xl flex items-center justify-center font-black transition-all ${
              val >= 1024 ? 'text-base' : val >= 128 ? 'text-lg' : 'text-xl'
            } ${TILE_STYLE[val] ?? 'bg-indigo-600 text-white'}`}
          >
            {val > 0 ? val : ''}
          </div>
        ))}

        {gameOver && (
          <div className="absolute inset-0 rounded-2xl bg-slate-950/80 flex flex-col items-center justify-center gap-2 text-center p-4">
            <p className="text-base font-black text-rose-400">No Moves Left</p>
            <p className="text-xs text-slate-300">Final Score: {score}</p>
            <button
              type="button"
              onClick={handleRestart}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
            >
              Play Again
            </button>
          </div>
        )}
      </div>

      {/* Controls + Undo / Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-4 gap-1.5 flex-1">
          <button
            type="button"
            aria-label="Slide Left"
            onClick={() => move('LEFT')}
            className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Slide Up"
            onClick={() => move('UP')}
            className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Slide Down"
            onClick={() => move('DOWN')}
            className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Slide Right"
            onClick={() => move('RIGHT')}
            className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleUndo}
          disabled={!prevSnapshot}
          className="h-11 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 flex items-center gap-1"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRestart}
          className="h-11 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
