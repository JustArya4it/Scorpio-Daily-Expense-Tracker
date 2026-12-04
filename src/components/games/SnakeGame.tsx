import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { playGameMoveSound, playGameOverSound, playGameScoreSound } from '../../utils/soundEffects';

type Point = { x: number; y: number };
type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

const GRID_SIZE = 18;
const CANVAS_PX = 288; // 18 * 16px
const CELL = CANVAS_PX / GRID_SIZE;

const OPPOSITE: Record<Dir, Dir> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT'
};

function spawnFood(snake: Point[]): Point {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const free: Point[] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  return free[Math.floor(Math.random() * Math.max(1, free.length))] ?? { x: 4, y: 4 };
}

export const SnakeGame: React.FC = () => {
  const { gameHighScores, recordGameHighScore } = useDatabase();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [wrapWalls, setWrapWalls] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(145);
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);

  const initialSnake: Point[] = [
    { x: 9, y: 9 },
    { x: 8, y: 9 },
    { x: 7, y: 9 }
  ];

  const gameRef = useRef<{
    snake: Point[];
    dir: Dir;
    nextDir: Dir;
    food: Point;
    score: number;
  }>({
    snake: initialSnake,
    dir: 'RIGHT',
    nextDir: 'RIGHT',
    food: { x: 13, y: 9 },
    score: 0
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { snake, food, dir } = gameRef.current;

    ctx.fillStyle = '#07110d';
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);

    // Subtle CRT grid
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, CANVAS_PX);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(CANVAS_PX, i * CELL);
      ctx.stroke();
    }

    // Food apple
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.fillRect(food.x * CELL + CELL / 2 - 1, food.y * CELL + 2, 3, 3);

    // Snake segments
    snake.forEach((seg, idx) => {
      const isHead = idx === 0;
      ctx.fillStyle = isHead ? '#34d399' : idx % 2 === 0 ? '#10b981' : '#059669';
      const pad = isHead ? 1 : 2;
      ctx.fillRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);
      if (isHead) {
        ctx.fillStyle = '#062016';
        const eyeOffX = dir === 'LEFT' ? 3 : dir === 'RIGHT' ? CELL - 5 : 4;
        const eyeOffY = dir === 'UP' ? 3 : dir === 'DOWN' ? CELL - 5 : 4;
        ctx.fillRect(seg.x * CELL + eyeOffX, seg.y * CELL + eyeOffY, 2.5, 2.5);
      }
    });
  }, []);

  const resetGame = useCallback(
    (startImmediately: boolean) => {
      const freshSnake: Point[] = [
        { x: 9, y: 9 },
        { x: 8, y: 9 },
        { x: 7, y: 9 }
      ];
      gameRef.current = {
        snake: freshSnake,
        dir: 'RIGHT',
        nextDir: 'RIGHT',
        food: spawnFood(freshSnake),
        score: 0
      };
      setScore(0);
      setGameOver(false);
      setRunning(startImmediately);
      draw();
    },
    [draw]
  );

  useEffect(() => {
    draw();
  }, [draw]);

  const queueDirection = useCallback(
    (next: Dir) => {
      if (OPPOSITE[gameRef.current.dir] === next) return;
      if (gameRef.current.nextDir !== next) {
        gameRef.current.nextDir = next;
        playGameMoveSound();
      }
      if (!running && !gameOver) {
        setRunning(true);
      }
    },
    [running, gameOver]
  );

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        queueDirection('UP');
      } else if (e.key === 'ArrowDown' || e.key === 's') {
        e.preventDefault();
        queueDirection('DOWN');
      } else if (e.key === 'ArrowLeft' || e.key === 'a') {
        e.preventDefault();
        queueDirection('LEFT');
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        e.preventDefault();
        queueDirection('RIGHT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [queueDirection]);

  // Game tick loop
  useEffect(() => {
    if (!running || gameOver) return;
    const timer = window.setInterval(() => {
      const g = gameRef.current;
      g.dir = g.nextDir;
      const head = g.snake[0];
      let nx = head.x + (g.dir === 'RIGHT' ? 1 : g.dir === 'LEFT' ? -1 : 0);
      let ny = head.y + (g.dir === 'DOWN' ? 1 : g.dir === 'UP' ? -1 : 0);

      if (wrapWalls) {
        nx = (nx + GRID_SIZE) % GRID_SIZE;
        ny = (ny + GRID_SIZE) % GRID_SIZE;
      } else if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) {
        setRunning(false);
        setGameOver(true);
        playGameOverSound();
        recordGameHighScore('snake', g.score, 'max');
        return;
      }

      const willEat = nx === g.food.x && ny === g.food.y;
      const bodyToCheck = willEat ? g.snake : g.snake.slice(0, -1);
      if (bodyToCheck.some((p) => p.x === nx && p.y === ny)) {
        setRunning(false);
        setGameOver(true);
        playGameOverSound();
        recordGameHighScore('snake', g.score, 'max');
        return;
      }

      const nextSnake = [{ x: nx, y: ny }, ...g.snake];
      if (!willEat) {
        nextSnake.pop();
      } else {
        g.score += 10;
        g.food = spawnFood(nextSnake);
        setScore(g.score);
        playGameScoreSound();
        recordGameHighScore('snake', g.score, 'max');
      }
      g.snake = nextSnake;
      draw();
    }, speedMs);

    return () => window.clearInterval(timer);
  }, [running, gameOver, speedMs, wrapWalls, draw, recordGameHighScore]);

  const bestScore = Math.max(score, gameHighScores.snake ?? 0);

  return (
    <div className="space-y-3 select-none">
      {/* Options row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1">
          {[
            { label: 'Chill', ms: 180 },
            { label: 'Classic', ms: 145 },
            { label: 'Turbo', ms: 100 }
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setSpeedMs(opt.ms)}
              className={`px-2.5 py-1 rounded-lg font-bold transition ${
                speedMs === opt.ms ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setWrapWalls((v) => !v)}
          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition ${
            wrapWalls
              ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-300'
              : 'bg-slate-900 border-slate-800 text-slate-400'
          }`}
        >
          Walls: {wrapWalls ? 'Wrap' : 'Solid'}
        </button>
      </div>

      {/* Scoreboard */}
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-emerald-400">Score: {score}</span>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-amber-300 font-bold flex items-center gap-1">
          <Trophy className="w-3.5 h-3.5" /> Best: {bestScore}
        </span>
      </div>

      {/* Canvas board */}
      <div className="relative mx-auto w-[288px] h-[288px] rounded-2xl overflow-hidden border-2 border-emerald-500/40 bg-[#07110d] shadow-lg touch-none">
        <canvas
          ref={canvasRef}
          width={CANVAS_PX}
          height={CANVAS_PX}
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
            if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
            if (Math.abs(dx) > Math.abs(dy)) {
              queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
            } else {
              queueDirection(dy > 0 ? 'DOWN' : 'UP');
            }
          }}
          className="block w-full h-full"
        />
        {(!running || gameOver) && (
          <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {gameOver ? (
              <>
                <p className="text-sm font-extrabold text-rose-400">Game Over</p>
                <p className="text-xs text-slate-300">Final Score: {score}</p>
              </>
            ) : (
              <p className="text-xs font-semibold text-emerald-300">Swipe or use D-Pad to steer</p>
            )}
            <button
              type="button"
              onClick={() => (gameOver ? resetGame(true) : setRunning(true))}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
            >
              <Play className="w-4 h-4" />
              {gameOver ? 'Play Again' : score > 0 ? 'Resume' : 'Start Snake'}
            </button>
          </div>
        )}
      </div>

      {/* Tactile Mobile D-Pad + Actions */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="grid grid-cols-3 gap-1.5 w-[156px]">
          <div />
          <button
            type="button"
            aria-label="Move Up"
            onClick={() => queueDirection('UP')}
            className="h-11 rounded-xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Move Left"
            onClick={() => queueDirection('LEFT')}
            className="h-11 rounded-xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Move Down"
            onClick={() => queueDirection('DOWN')}
            className="h-11 rounded-xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Move Right"
            onClick={() => queueDirection('RIGHT')}
            className="h-11 rounded-xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            disabled={gameOver}
            className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => resetGame(false)}
            className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
        </div>
      </div>
    </div>
  );
};
