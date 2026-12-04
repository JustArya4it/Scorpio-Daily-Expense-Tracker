import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronsDown,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Trophy
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  playGameMoveSound,
  playGameOverSound,
  playGameScoreSound,
  playGameWinSound
} from '../../utils/soundEffects';

const COLS = 10;
const ROWS = 18;
const CELL = 17;
const W = COLS * CELL; // 170px -> scaled nicely inside crisp container
const H = ROWS * CELL; // 306px

const SHAPES: Array<{ shape: number[][]; color: string }> = [
  { shape: [[1, 1, 1, 1]], color: '#06b6d4' }, // I
  { shape: [[1, 1], [1, 1]], color: '#facc15' }, // O
  { shape: [[0, 1, 0], [1, 1, 1]], color: '#a855f7' }, // T
  { shape: [[0, 1, 1], [1, 1, 0]], color: '#10b981' }, // S
  { shape: [[1, 1, 0], [0, 1, 1]], color: '#f43f5e' }, // Z
  { shape: [[1, 0, 0], [1, 1, 1]], color: '#3b82f6' }, // J
  { shape: [[0, 0, 1], [1, 1, 1]], color: '#f97316' } // L
];

interface ActivePiece {
  x: number;
  y: number;
  matrix: number[][];
  color: string;
}

function emptyBoard(): (string | null)[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomTemplate() {
  return SHAPES[Math.floor(Math.random() * SHAPES.length)];
}

function spawnPiece(tpl: { shape: number[][]; color: string }): ActivePiece {
  return {
    x: Math.floor((COLS - tpl.shape[0].length) / 2),
    y: 0,
    matrix: tpl.shape.map((r) => [...r]),
    color: tpl.color
  };
}

function collides(board: (string | null)[][], piece: ActivePiece, dx = 0, dy = 0, mat = piece.matrix): boolean {
  for (let r = 0; r < mat.length; r++) {
    for (let c = 0; c < mat[r].length; c++) {
      if (!mat[r][c]) continue;
      const nx = piece.x + c + dx;
      const ny = piece.y + r + dy;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx] !== null) return true;
    }
  }
  return false;
}

function rotateMatrixCW(m: number[][]): number[][] {
  const rows = m.length;
  const cols = m[0].length;
  const out: number[][] = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[c][rows - 1 - r] = m[r][c];
    }
  }
  return out;
}

export const TetrisGame: React.FC = () => {
  const { gameHighScores, recordGameHighScore } = useDatabase();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [nextTpl, setNextTpl] = useState<{ shape: number[][]; color: string }>(() => randomTemplate());

  const ref = useRef<{
    board: (string | null)[][];
    piece: ActivePiece;
    next: { shape: number[][]; color: string };
    score: number;
    lines: number;
  }>({
    board: emptyBoard(),
    piece: spawnPiece(randomTemplate()),
    next: nextTpl,
    score: 0,
    lines: 0
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { board, piece } = ref.current;

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // Grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * CELL, 0);
      ctx.lineTo(c * CELL, H);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * CELL);
      ctx.lineTo(W, r * CELL);
      ctx.stroke();
    }

    // Placed blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const col = board[r][c];
        if (col) {
          ctx.fillStyle = col;
          ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
        }
      }
    }

    // Ghost shadow
    let ghostY = 0;
    while (!collides(board, piece, 0, ghostY + 1)) ghostY++;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[r].length; c++) {
        if (!piece.matrix[r][c]) continue;
        ctx.fillRect((piece.x + c) * CELL + 1, (piece.y + ghostY + r) * CELL + 1, CELL - 2, CELL - 2);
      }
    }

    // Active piece
    ctx.fillStyle = piece.color;
    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[r].length; c++) {
        if (!piece.matrix[r][c]) continue;
        ctx.fillRect((piece.x + c) * CELL + 1, (piece.y + r) * CELL + 1, CELL - 2, CELL - 2);
      }
    }
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  const lockAndSpawn = useCallback(() => {
    const g = ref.current;
    const nextBoard = g.board.map((r) => [...r]);
    for (let r = 0; r < g.piece.matrix.length; r++) {
      for (let c = 0; c < g.piece.matrix[r].length; c++) {
        if (!g.piece.matrix[r][c]) continue;
        const py = g.piece.y + r;
        const px = g.piece.x + c;
        if (py >= 0 && py < ROWS && px >= 0 && px < COLS) {
          nextBoard[py][px] = g.piece.color;
        }
      }
    }

    const kept = nextBoard.filter((row) => row.some((cell) => cell === null));
    const cleared = ROWS - kept.length;
    while (kept.length < ROWS) kept.unshift(Array(COLS).fill(null));
    g.board = kept;

    if (cleared > 0) {
      const pts = cleared === 1 ? 100 : cleared === 2 ? 300 : cleared === 3 ? 500 : 800;
      g.score += pts;
      g.lines += cleared;
      setScore(g.score);
      setLines(g.lines);
      if (cleared >= 3) playGameWinSound();
      else playGameScoreSound();
      recordGameHighScore('tetris', g.score, 'max');
    } else {
      g.score += 10;
      setScore(g.score);
      recordGameHighScore('tetris', g.score, 'max');
    }

    const spawned = spawnPiece(g.next);
    const freshNext = randomTemplate();
    g.piece = spawned;
    g.next = freshNext;
    setNextTpl(freshNext);

    if (collides(g.board, spawned, 0, 0)) {
      setGameOver(true);
      setRunning(false);
      playGameOverSound();
      recordGameHighScore('tetris', g.score, 'max');
    }
    draw();
  }, [draw, recordGameHighScore]);

  const tryMove = useCallback(
    (dx: number, dy: number): boolean => {
      const g = ref.current;
      if (gameOver) return false;
      if (!collides(g.board, g.piece, dx, dy)) {
        g.piece = { ...g.piece, x: g.piece.x + dx, y: g.piece.y + dy };
        if (dx !== 0) playGameMoveSound();
        draw();
        return true;
      }
      if (dy > 0) {
        lockAndSpawn();
      }
      return false;
    },
    [draw, gameOver, lockAndSpawn]
  );

  const rotate = useCallback(() => {
    if (gameOver) return;
    const g = ref.current;
    const rotated = rotateMatrixCW(g.piece.matrix);
    for (const kickX of [0, -1, 1, -2, 2]) {
      if (!collides(g.board, g.piece, kickX, 0, rotated)) {
        g.piece = { ...g.piece, x: g.piece.x + kickX, matrix: rotated };
        playGameMoveSound();
        draw();
        return;
      }
    }
  }, [draw, gameOver]);

  const hardDrop = useCallback(() => {
    if (gameOver) return;
    const g = ref.current;
    let dy = 0;
    while (!collides(g.board, g.piece, 0, dy + 1)) dy++;
    g.piece = { ...g.piece, y: g.piece.y + dy };
    playGameMoveSound();
    lockAndSpawn();
  }, [gameOver, lockAndSpawn]);

  const resetGame = (startNow: boolean) => {
    const first = randomTemplate();
    const upcoming = randomTemplate();
    ref.current = {
      board: emptyBoard(),
      piece: spawnPiece(first),
      next: upcoming,
      score: 0,
      lines: 0
    };
    setNextTpl(upcoming);
    setScore(0);
    setLines(0);
    setGameOver(false);
    setRunning(startNow);
    draw();
  };

  useEffect(() => {
    if (!running || gameOver) return;
    const levelDelay = Math.max(180, 560 - Math.floor(lines / 5) * 45);
    const id = window.setInterval(() => {
      tryMove(0, 1);
    }, levelDelay);
    return () => window.clearInterval(id);
  }, [running, gameOver, lines, tryMove]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!running || gameOver) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        tryMove(-1, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        tryMove(1, 0);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        tryMove(0, 1);
      } else if (e.key === 'ArrowUp' || e.key === ' ') {
        e.preventDefault();
        if (e.key === ' ') hardDrop();
        else rotate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, gameOver, tryMove, rotate, hardDrop]);

  const best = Math.max(score, gameHighScores.tetris ?? 0);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-indigo-400">
          Score: {score} <span className="text-slate-400">• Lines: {lines}</span>
        </span>
        <span className="font-bold text-amber-300 flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5" /> Best: {best}
        </span>
      </div>

      {/* Playfield + Side Preview */}
      <div className="flex items-start justify-center gap-3">
        <div className="relative w-[204px] h-[366px] rounded-2xl overflow-hidden border-2 border-indigo-500/40 bg-[#070b14] shadow-lg">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            onClick={() => running && !gameOver && rotate()}
            className="block w-full h-full cursor-pointer"
          />
          {(!running || gameOver) && (
            <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 p-3 text-center">
              {gameOver ? (
                <>
                  <p className="text-sm font-extrabold text-rose-400">Topped Out!</p>
                  <p className="text-xs text-slate-300">Score: {score}</p>
                </>
              ) : (
                <p className="text-[11px] text-indigo-300 font-semibold">Tap board to rotate</p>
              )}
              <button
                type="button"
                onClick={() => (gameOver ? resetGame(true) : setRunning(true))}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Play className="w-4 h-4" />
                {gameOver ? 'Play Again' : score > 0 ? 'Resume' : 'Start Drop'}
              </button>
            </div>
          )}
        </div>

        <div className="w-20 space-y-2">
          <div className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-center">
            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1.5">Next</p>
            <div className="flex flex-col items-center justify-center min-h-[44px] gap-0.5">
              {nextTpl.shape.map((row, r) => (
                <div key={r} className="flex gap-0.5">
                  {row.map((cell, c) => (
                    <div
                      key={c}
                      className="w-3 h-3 rounded-[2px]"
                      style={{ backgroundColor: cell ? nextTpl.color : 'transparent' }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            disabled={gameOver}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={() => resetGame(false)}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* Touch Arcade Controls */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => running && tryMove(-1, 0)}
          className="h-12 rounded-xl bg-slate-800 active:bg-indigo-600 border border-slate-700 flex items-center justify-center text-slate-100"
          aria-label="Move Left"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => running && tryMove(0, 1)}
          className="h-12 rounded-xl bg-slate-800 active:bg-indigo-600 border border-slate-700 flex items-center justify-center text-slate-100"
          aria-label="Soft Drop"
        >
          <ArrowDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => running && rotate()}
          className="h-12 rounded-xl bg-indigo-900/60 active:bg-indigo-600 border border-indigo-500/50 flex items-center justify-center text-indigo-200"
          aria-label="Rotate"
        >
          <RotateCw className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => running && hardDrop()}
          className="h-12 rounded-xl bg-slate-800 active:bg-indigo-600 border border-slate-700 flex items-center justify-center text-amber-300"
          aria-label="Hard Drop"
        >
          <ChevronsDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => running && tryMove(1, 0)}
          className="h-12 rounded-xl bg-slate-800 active:bg-indigo-600 border border-slate-700 flex items-center justify-center text-slate-100"
          aria-label="Move Right"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
