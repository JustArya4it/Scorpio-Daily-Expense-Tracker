import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, Play, RotateCcw, Trophy } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  playGameMoveSound,
  playGameOverSound,
  playGameScoreSound,
  playGameWinSound
} from '../../utils/soundEffects';

type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

// 15x15 classic maze: # wall, . pellet, o power orb, ' ' empty
const BASE_MAZE = [
  '###############',
  '#o.....#.....o#',
  '#.##.#.#.#.##.#',
  '#.............#',
  '#.##.#.###.#.##',
  '#....#..#..#..#',
  '####.## # ##.##',
  '#...... ......#',
  '####.# ### #.####'.slice(0, 15),
  '#....#..#..#..#',
  '#.##.###.###.##',
  '#.............#',
  '#.##.#.#.#.##.#',
  '#o.....#.....o#',
  '###############'
];

const ROWS = 15;
const COLS = 15;
const CELL = 19;
const PX = COLS * CELL; // 285px

const DELTA: Record<Dir, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 }
};

interface Ghost {
  x: number;
  y: number;
  dir: Dir;
  color: string;
}

function buildGrid(): string[][] {
  return BASE_MAZE.map((r) => r.padEnd(COLS, '#').slice(0, COLS).split(''));
}

export const MazeMuncherGame: React.FC = () => {
  const { gameHighScores, recordGameHighScore } = useDatabase();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);

  const ref = useRef<{
    grid: string[][];
    px: number;
    py: number;
    dir: Dir;
    nextDir: Dir;
    ghosts: Ghost[];
    powerTicks: number;
    score: number;
    lives: number;
    mouthOpen: boolean;
  }>({
    grid: buildGrid(),
    px: 7,
    py: 11,
    dir: 'RIGHT',
    nextDir: 'RIGHT',
    ghosts: [
      { x: 7, y: 7, dir: 'LEFT', color: '#f43f5e' },
      { x: 7, y: 5, dir: 'RIGHT', color: '#38bdf8' }
    ],
    powerTicks: 0,
    score: 0,
    lives: 3,
    mouthOpen: true
  });

  const isWall = (grid: string[][], x: number, y: number) =>
    y < 0 || y >= ROWS || x < 0 || x >= COLS || grid[y][x] === '#';

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const g = ref.current;

    ctx.fillStyle = '#050816';
    ctx.fillRect(0, 0, PX, PX);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const ch = g.grid[y][x];
        if (ch === '#') {
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 1;
          ctx.strokeRect(x * CELL + 1.5, y * CELL + 1.5, CELL - 3, CELL - 3);
        } else if (ch === '.') {
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch === 'o') {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Ghosts
    for (const gh of g.ghosts) {
      const cx = gh.x * CELL + CELL / 2;
      const cy = gh.y * CELL + CELL / 2;
      ctx.fillStyle = g.powerTicks > 0 ? '#60a5fa' : gh.color;
      ctx.beginPath();
      ctx.arc(cx, cy - 1, CELL * 0.38, Math.PI, 0);
      ctx.lineTo(cx + CELL * 0.38, cy + CELL * 0.38);
      ctx.lineTo(cx - CELL * 0.38, cy + CELL * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 2, 2.2, 0, Math.PI * 2);
      ctx.arc(cx + 3, cy - 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Muncher
    const mx = g.px * CELL + CELL / 2;
    const my = g.py * CELL + CELL / 2;
    const baseAngle =
      g.dir === 'RIGHT' ? 0 : g.dir === 'DOWN' ? Math.PI / 2 : g.dir === 'LEFT' ? Math.PI : -Math.PI / 2;
    const mouth = g.mouthOpen ? 0.45 : 0.08;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.arc(mx, my, CELL * 0.41, baseAngle + mouth, baseAngle + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  const queueDir = useCallback(
    (d: Dir) => {
      ref.current.nextDir = d;
      if (!running && !gameOver && !won) {
        setRunning(true);
      }
    },
    [running, gameOver, won]
  );

  const resetGame = (startNow: boolean) => {
    ref.current = {
      grid: buildGrid(),
      px: 7,
      py: 11,
      dir: 'RIGHT',
      nextDir: 'RIGHT',
      ghosts: [
        { x: 7, y: 7, dir: 'LEFT', color: '#f43f5e' },
        { x: 7, y: 5, dir: 'RIGHT', color: '#38bdf8' }
      ],
      powerTicks: 0,
      score: 0,
      lives: 3,
      mouthOpen: true
    };
    setScore(0);
    setLives(3);
    setGameOver(false);
    setWon(false);
    setRunning(startNow);
    draw();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        queueDir('UP');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        queueDir('DOWN');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        queueDir('LEFT');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        queueDir('RIGHT');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [queueDir]);

  useEffect(() => {
    if (!running || gameOver || won) return;
    const id = window.setInterval(() => {
      const g = ref.current;
      g.mouthOpen = !g.mouthOpen;

      const tryTurn = DELTA[g.nextDir];
      if (!isWall(g.grid, g.px + tryTurn.dx, g.py + tryTurn.dy)) {
        g.dir = g.nextDir;
      }
      const move = DELTA[g.dir];
      if (!isWall(g.grid, g.px + move.dx, g.py + move.dy)) {
        g.px += move.dx;
        g.py += move.dy;
      }

      const cell = g.grid[g.py][g.px];
      if (cell === '.' || cell === 'o') {
        g.grid[g.py][g.px] = ' ';
        const pts = cell === 'o' ? 50 : 10;
        g.score += pts;
        if (cell === 'o') {
          g.powerTicks = 28;
          playGameScoreSound();
        } else {
          playGameMoveSound();
        }
        setScore(g.score);
        recordGameHighScore('mazemuncher', g.score, 'max');
      }

      // Check victory (all dots eaten)
      const pelletsLeft = g.grid.some((row) => row.some((c) => c === '.' || c === 'o'));
      if (!pelletsLeft) {
        setWon(true);
        setRunning(false);
        playGameWinSound();
        recordGameHighScore('mazemuncher', g.score + 100, 'max');
        setScore(g.score + 100);
        draw();
        return;
      }

      // Move ghosts
      const dirs: Dir[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
      g.ghosts.forEach((gh) => {
        const valid = dirs.filter((d) => !isWall(g.grid, gh.x + DELTA[d].dx, gh.y + DELTA[d].dy));
        if (valid.length === 0) return;
        const opp: Record<Dir, Dir> = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };
        const preferred = valid.filter((d) => d !== opp[gh.dir]);
        const choices = preferred.length > 0 ? preferred : valid;
        if (!choices.includes(gh.dir) || Math.random() < 0.3) {
          gh.dir = choices[Math.floor(Math.random() * choices.length)];
        }
        gh.x += DELTA[gh.dir].dx;
        gh.y += DELTA[gh.dir].dy;
      });

      if (g.powerTicks > 0) g.powerTicks -= 1;

      // Ghost collision
      for (const gh of g.ghosts) {
        if (gh.x === g.px && gh.y === g.py) {
          if (g.powerTicks > 0) {
            gh.x = 7;
            gh.y = 7;
            g.score += 150;
            setScore(g.score);
            playGameScoreSound();
            recordGameHighScore('mazemuncher', g.score, 'max');
          } else {
            g.lives -= 1;
            setLives(g.lives);
            if (g.lives <= 0) {
              setGameOver(true);
              setRunning(false);
              playGameOverSound();
              draw();
              return;
            }
            g.px = 7;
            g.py = 11;
            playGameOverSound();
            break;
          }
        }
      }

      draw();
    }, 175);

    return () => window.clearInterval(id);
  }, [running, gameOver, won, draw, recordGameHighScore]);

  const best = Math.max(score, gameHighScores.mazemuncher ?? 0);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-yellow-400">Score: {score}</span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-0.5 text-rose-400">
            {Array.from({ length: Math.max(0, lives) }).map((_, i) => (
              <Heart key={i} className="w-3.5 h-3.5 fill-rose-500" />
            ))}
          </span>
          <span className="text-amber-300 font-bold flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" /> {best}
          </span>
        </div>
      </div>

      <div className="relative mx-auto w-[285px] h-[285px] rounded-2xl overflow-hidden border-2 border-yellow-500/40 bg-[#050816] shadow-lg touch-none">
        <canvas
          ref={canvasRef}
          width={PX}
          height={PX}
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
            if (Math.abs(dx) < 15 && Math.abs(dy) < 15) return;
            if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? 'RIGHT' : 'LEFT');
            else queueDir(dy > 0 ? 'DOWN' : 'UP');
          }}
          className="block w-full h-full"
        />
        {(!running || gameOver || won) && (
          <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {won ? (
              <>
                <p className="text-sm font-extrabold text-emerald-400">Maze Cleared!</p>
                <p className="text-xs text-slate-300">Score: {score}</p>
              </>
            ) : gameOver ? (
              <>
                <p className="text-sm font-extrabold text-rose-400">Caught by Ghost!</p>
                <p className="text-xs text-slate-300">Score: {score}</p>
              </>
            ) : (
              <p className="text-xs text-yellow-300 font-semibold">Eat all pellets &amp; power orbs</p>
            )}
            <button
              type="button"
              onClick={() => (gameOver || won ? resetGame(true) : setRunning(true))}
              className="px-4 py-2 rounded-xl bg-yellow-500 hover:bg-yellow-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" />
              {gameOver || won ? 'Play Again' : score > 0 ? 'Resume' : 'Start Maze'}
            </button>
          </div>
        )}
      </div>

      {/* D-Pad + Reset */}
      <div className="flex items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-1.5 w-[156px]">
          <div />
          <button
            type="button"
            aria-label="Maze Up"
            onClick={() => queueDir('UP')}
            className="h-11 rounded-xl bg-slate-800 active:bg-yellow-500 active:text-slate-950 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Maze Left"
            onClick={() => queueDir('LEFT')}
            className="h-11 rounded-xl bg-slate-800 active:bg-yellow-500 active:text-slate-950 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Maze Down"
            onClick={() => queueDir('DOWN')}
            className="h-11 rounded-xl bg-slate-800 active:bg-yellow-500 active:text-slate-950 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Maze Right"
            onClick={() => queueDir('RIGHT')}
            className="h-11 rounded-xl bg-slate-800 active:bg-yellow-500 active:text-slate-950 border border-slate-700 flex items-center justify-center text-slate-100"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => resetGame(false)}
          className="h-12 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" /> Reset Maze
        </button>
      </div>
    </div>
  );
};
