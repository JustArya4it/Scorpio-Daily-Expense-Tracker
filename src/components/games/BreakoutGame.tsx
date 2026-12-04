import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, Play, RotateCcw, Trophy } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import {
  playGameMoveSound,
  playGameOverSound,
  playGameScoreSound,
  playGameWinSound
} from '../../utils/soundEffects';

const W = 288;
const H = 340;
const PADDLE_W = 68;
const PADDLE_H = 10;
const BALL_R = 6;
const ROWS = 5;
const COLS = 7;

const ROW_COLORS = ['#f43f5e', '#f59e0b', '#eab308', '#10b981', '#06b6d4'];

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  color: string;
  pts: number;
}

function buildBricks(): Brick[] {
  const bricks: Brick[] = [];
  const gap = 4;
  const padX = 10;
  const brickW = (W - padX * 2 - gap * (COLS - 1)) / COLS;
  const brickH = 14;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      bricks.push({
        x: padX + c * (brickW + gap),
        y: 36 + r * (brickH + gap),
        w: brickW,
        h: brickH,
        alive: true,
        color: ROW_COLORS[r % ROW_COLORS.length],
        pts: (ROWS - r) * 10
      });
    }
  }
  return bricks;
}

export const BreakoutGame: React.FC = () => {
  const { gameHighScores, recordGameHighScore } = useDatabase();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [gameOver, setGameOver] = useState(false);

  const ref = useRef({
    paddleX: (W - PADDLE_W) / 2,
    ballX: W / 2,
    ballY: H - 50,
    vx: 2.6,
    vy: -3.2,
    bricks: buildBricks(),
    score: 0,
    lives: 3,
    level: 1,
    holdDir: 0 // -1 left, 1 right, 0 idle
  });

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const g = ref.current;

    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, W, H);

    // Subtle grid glow
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    for (let y = 32; y < H; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Bricks
    for (const b of g.bricks) {
      if (!b.alive) continue;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(b.x + 2, b.y + 1, b.w - 4, 3);
    }

    // Paddle
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(g.paddleX, H - 24, PADDLE_W, PADDLE_H);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(g.paddleX + 6, H - 23, PADDLE_W - 12, 2);

    // Ball
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(g.ballX, g.ballY, BALL_R, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const resetGame = useCallback(
    (startNow: boolean) => {
      ref.current = {
        paddleX: (W - PADDLE_W) / 2,
        ballX: W / 2,
        ballY: H - 50,
        vx: (Math.random() > 0.5 ? 1 : -1) * 2.5,
        vy: -3.2,
        bricks: buildBricks(),
        score: 0,
        lives: 3,
        level: 1,
        holdDir: 0
      };
      setScore(0);
      setLives(3);
      setLevel(1);
      setGameOver(false);
      setRunning(startNow);
      drawFrame();
    },
    [drawFrame]
  );

  useEffect(() => {
    drawFrame();
  }, [drawFrame]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') ref.current.holdDir = -1;
      if (e.key === 'ArrowRight' || e.key === 'd') ref.current.holdDir = 1;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) ref.current.holdDir = 0;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (!running || gameOver) return;
    let raf = 0;
    const step = () => {
      const g = ref.current;
      if (g.holdDir !== 0) {
        g.paddleX = Math.max(4, Math.min(W - PADDLE_W - 4, g.paddleX + g.holdDir * 5.2));
      }

      g.ballX += g.vx;
      g.ballY += g.vy;

      // Side & ceiling bounce
      if (g.ballX - BALL_R < 0) {
        g.ballX = BALL_R;
        g.vx = Math.abs(g.vx);
        playGameMoveSound();
      } else if (g.ballX + BALL_R > W) {
        g.ballX = W - BALL_R;
        g.vx = -Math.abs(g.vx);
        playGameMoveSound();
      }
      if (g.ballY - BALL_R < 0) {
        g.ballY = BALL_R;
        g.vy = Math.abs(g.vy);
        playGameMoveSound();
      }

      // Paddle bounce
      const paddleTop = H - 24;
      if (
        g.vy > 0 &&
        g.ballY + BALL_R >= paddleTop &&
        g.ballY - BALL_R <= paddleTop + PADDLE_H &&
        g.ballX >= g.paddleX - 4 &&
        g.ballX <= g.paddleX + PADDLE_W + 4
      ) {
        const hitRatio = (g.ballX - (g.paddleX + PADDLE_W / 2)) / (PADDLE_W / 2);
        const speed = Math.min(6.2, Math.hypot(g.vx, g.vy) * 1.01);
        g.vx = hitRatio * speed * 0.85;
        g.vy = -Math.max(2.6, Math.sqrt(Math.max(4, speed * speed - g.vx * g.vx)));
        g.ballY = paddleTop - BALL_R - 1;
        playGameMoveSound();
      }

      // Brick collision
      for (const b of g.bricks) {
        if (!b.alive) continue;
        if (
          g.ballX + BALL_R > b.x &&
          g.ballX - BALL_R < b.x + b.w &&
          g.ballY + BALL_R > b.y &&
          g.ballY - BALL_R < b.y + b.h
        ) {
          b.alive = false;
          g.vy = -g.vy;
          g.score += b.pts;
          setScore(g.score);
          playGameScoreSound();
          recordGameHighScore('breakout', g.score, 'max');
          break;
        }
      }

      // Stage cleared
      if (g.bricks.every((b) => !b.alive)) {
        g.level += 1;
        g.score += 100;
        setLevel(g.level);
        setScore(g.score);
        g.bricks = buildBricks();
        g.ballX = W / 2;
        g.ballY = H - 56;
        g.vy = -Math.min(5.2, 3.2 + g.level * 0.35);
        playGameWinSound();
        recordGameHighScore('breakout', g.score, 'max');
      }

      // Missed ball
      if (g.ballY - BALL_R > H) {
        g.lives -= 1;
        setLives(g.lives);
        if (g.lives <= 0) {
          setGameOver(true);
          setRunning(false);
          playGameOverSound();
          recordGameHighScore('breakout', g.score, 'max');
          drawFrame();
          return;
        }
        g.ballX = g.paddleX + PADDLE_W / 2;
        g.ballY = H - 44;
        g.vx = (Math.random() > 0.5 ? 1 : -1) * 2.5;
        g.vy = -3.2;
      }

      drawFrame();
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [running, gameOver, drawFrame, recordGameHighScore]);

  const movePaddleFromTouch = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    ref.current.paddleX = Math.max(4, Math.min(W - PADDLE_W - 4, relX - PADDLE_W / 2));
    if (!running) drawFrame();
  };

  const bestScore = Math.max(score, gameHighScores.breakout ?? 0);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-cyan-400">
          Score: {score} <span className="text-slate-400">• Lv {level}</span>
        </span>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-0.5 text-rose-400">
            {Array.from({ length: Math.max(0, lives) }).map((_, i) => (
              <Heart key={i} className="w-3.5 h-3.5 fill-rose-500" />
            ))}
          </span>
          <span className="text-amber-300 font-bold flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" /> {bestScore}
          </span>
        </div>
      </div>

      <div className="relative mx-auto w-[288px] h-[340px] rounded-2xl overflow-hidden border-2 border-cyan-500/40 bg-[#070b14] shadow-lg touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onTouchStart={(e) => movePaddleFromTouch(e.touches[0].clientX)}
          onTouchMove={(e) => movePaddleFromTouch(e.touches[0].clientX)}
          onMouseMove={(e) => {
            if (e.buttons === 1 || running) movePaddleFromTouch(e.clientX);
          }}
          className="block w-full h-full cursor-ew-resize"
        />
        {(!running || gameOver) && (
          <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {gameOver ? (
              <>
                <p className="text-sm font-extrabold text-rose-400">Out of Lives!</p>
                <p className="text-xs text-slate-300">Score: {score}</p>
              </>
            ) : (
              <p className="text-xs text-cyan-300 font-semibold">Drag across screen or use Left / Right</p>
            )}
            <button
              type="button"
              onClick={() => (gameOver ? resetGame(true) : setRunning(true))}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" />
              {gameOver ? 'Play Again' : score > 0 ? 'Resume' : 'Launch Ball'}
            </button>
          </div>
        )}
      </div>

      {/* Large Mobile Hold Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onTouchStart={() => (ref.current.holdDir = -1)}
          onTouchEnd={() => (ref.current.holdDir = 0)}
          onMouseDown={() => (ref.current.holdDir = -1)}
          onMouseUp={() => (ref.current.holdDir = 0)}
          onMouseLeave={() => (ref.current.holdDir = 0)}
          className="flex-1 h-12 rounded-xl bg-slate-800 active:bg-cyan-600 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1"
        >
          <ChevronLeft className="w-5 h-5" /> Left
        </button>
        <button
          type="button"
          onClick={() => resetGame(false)}
          className="h-12 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
        >
          <RotateCcw className="w-4 h-4" /> Reset
        </button>
        <button
          type="button"
          onTouchStart={() => (ref.current.holdDir = 1)}
          onTouchEnd={() => (ref.current.holdDir = 0)}
          onMouseDown={() => (ref.current.holdDir = 1)}
          onMouseUp={() => (ref.current.holdDir = 0)}
          onMouseLeave={() => (ref.current.holdDir = 0)}
          className="flex-1 h-12 rounded-xl bg-slate-800 active:bg-cyan-600 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1"
        >
          Right <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
