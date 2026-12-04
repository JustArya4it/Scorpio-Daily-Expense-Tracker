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
const SHIP_W = 28;
const SHIP_Y = H - 30;

interface Invader {
  x: number;
  y: number;
  alive: boolean;
  color: string;
  pts: number;
}

interface Bullet {
  x: number;
  y: number;
  vy: number;
  fromEnemy?: boolean;
}

function buildWave(waveNum: number): Invader[] {
  const list: Invader[] = [];
  const colors = ['#f43f5e', '#a855f7', '#06b6d4', '#10b981'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      list.push({
        x: 28 + c * 40,
        y: 36 + r * 28,
        alive: true,
        color: colors[r % colors.length],
        pts: (4 - r) * 10 * waveNum
      });
    }
  }
  return list;
}

export const SpaceBlasterGame: React.FC = () => {
  const { gameHighScores, recordGameHighScore } = useDatabase();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [wave, setWave] = useState(1);

  const ref = useRef({
    shipX: W / 2,
    holdDir: 0,
    invaders: buildWave(1),
    invDir: 1,
    invSpeed: 0.75,
    bullets: [] as Bullet[],
    fireCooldown: 0,
    score: 0,
    lives: 3,
    wave: 1,
    stars: Array.from({ length: 28 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: Math.random() * 1.5 + 0.5
    }))
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const g = ref.current;

    ctx.fillStyle = '#040611';
    ctx.fillRect(0, 0, W, H);

    // Stars
    ctx.fillStyle = 'rgba(226, 232, 240, 0.5)';
    for (const st of g.stars) {
      ctx.fillRect(st.x, st.y, st.s, st.s);
    }

    // Invaders
    for (const inv of g.invaders) {
      if (!inv.alive) continue;
      ctx.fillStyle = inv.color;
      ctx.fillRect(inv.x - 10, inv.y - 7, 20, 14);
      ctx.fillStyle = '#040611';
      ctx.fillRect(inv.x - 6, inv.y - 3, 4, 4);
      ctx.fillRect(inv.x + 2, inv.y - 3, 4, 4);
    }

    // Player Starfighter
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(g.shipX, SHIP_Y - 12);
    ctx.lineTo(g.shipX - SHIP_W / 2, SHIP_Y + 8);
    ctx.lineTo(g.shipX + SHIP_W / 2, SHIP_Y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(g.shipX - 2, SHIP_Y - 14, 4, 5);

    // Bullets
    for (const b of g.bullets) {
      ctx.fillStyle = b.fromEnemy ? '#fb7185' : '#fde047';
      ctx.fillRect(b.x - 2, b.y - 5, 4, 10);
    }
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  const resetGame = useCallback(
    (startNow: boolean) => {
      ref.current = {
        ...ref.current,
        shipX: W / 2,
        holdDir: 0,
        invaders: buildWave(1),
        invDir: 1,
        invSpeed: 0.75,
        bullets: [],
        fireCooldown: 0,
        score: 0,
        lives: 3,
        wave: 1
      };
      setScore(0);
      setLives(3);
      setWave(1);
      setGameOver(false);
      setRunning(startNow);
      draw();
    },
    [draw]
  );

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
        g.shipX = Math.max(18, Math.min(W - 18, g.shipX + g.holdDir * 4.4));
      }

      // Animate starfield
      for (const st of g.stars) {
        st.y += 0.35;
        if (st.y > H) {
          st.y = 0;
          st.x = Math.random() * W;
        }
      }

      // Auto-fire blaster
      if (g.fireCooldown <= 0) {
        g.bullets.push({ x: g.shipX, y: SHIP_Y - 14, vy: -6.2 });
        g.fireCooldown = 16;
      } else {
        g.fireCooldown -= 1;
      }

      // Enemy formation sweep
      let hitWall = false;
      for (const inv of g.invaders) {
        if (!inv.alive) continue;
        inv.x += g.invDir * g.invSpeed;
        if (inv.x > W - 18 || inv.x < 18) hitWall = true;
      }
      if (hitWall) {
        g.invDir *= -1;
        for (const inv of g.invaders) {
          if (inv.alive) inv.y += 12;
        }
      }

      // Random enemy shot
      const aliveInvaders = g.invaders.filter((i) => i.alive);
      if (aliveInvaders.length > 0 && Math.random() < 0.025 + g.wave * 0.006) {
        const shooter = aliveInvaders[Math.floor(Math.random() * aliveInvaders.length)];
        g.bullets.push({ x: shooter.x, y: shooter.y + 8, vy: 3.3, fromEnemy: true });
      }

      // Update bullets & collisions
      const remainingBullets: Bullet[] = [];
      for (const b of g.bullets) {
        b.y += b.vy;
        if (b.y < -12 || b.y > H + 12) continue;

        if (b.fromEnemy) {
          if (Math.abs(b.x - g.shipX) < SHIP_W / 2 && Math.abs(b.y - SHIP_Y) < 12) {
            g.lives -= 1;
            setLives(g.lives);
            if (g.lives <= 0) {
              setGameOver(true);
              setRunning(false);
              playGameOverSound();
              recordGameHighScore('spaceblaster', g.score, 'max');
              draw();
              return;
            }
            playGameMoveSound();
            continue;
          }
          remainingBullets.push(b);
        } else {
          let hit = false;
          for (const inv of g.invaders) {
            if (!inv.alive) continue;
            if (Math.abs(b.x - inv.x) < 12 && Math.abs(b.y - inv.y) < 10) {
              inv.alive = false;
              hit = true;
              g.score += inv.pts;
              setScore(g.score);
              playGameScoreSound();
              recordGameHighScore('spaceblaster', g.score, 'max');
              break;
            }
          }
          if (!hit) remainingBullets.push(b);
        }
      }
      g.bullets = remainingBullets;

      // Invaders breached defense line
      if (g.invaders.some((i) => i.alive && i.y >= SHIP_Y - 12)) {
        setGameOver(true);
        setRunning(false);
        playGameOverSound();
        recordGameHighScore('spaceblaster', g.score, 'max');
        draw();
        return;
      }

      // Wave cleared
      if (g.invaders.every((i) => !i.alive)) {
        g.wave += 1;
        g.invSpeed = Math.min(2.1, 0.75 + g.wave * 0.18);
        g.invaders = buildWave(g.wave);
        g.bullets = [];
        setWave(g.wave);
        playGameWinSound();
      }

      draw();
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [running, gameOver, draw, recordGameHighScore]);

  const steerFromTouch = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    ref.current.shipX = Math.max(18, Math.min(W - 18, relX));
    if (!running) draw();
  };

  const best = Math.max(score, gameHighScores.spaceblaster ?? 0);

  return (
    <div className="space-y-3 select-none">
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-sky-400">
          Score: {score} <span className="text-slate-400">• Wave {wave}</span>
        </span>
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

      <div className="relative mx-auto w-[288px] h-[340px] rounded-2xl overflow-hidden border-2 border-sky-500/40 bg-[#040611] shadow-lg touch-none">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onTouchStart={(e) => steerFromTouch(e.touches[0].clientX)}
          onTouchMove={(e) => steerFromTouch(e.touches[0].clientX)}
          className="block w-full h-full"
        />
        {(!running || gameOver) && (
          <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {gameOver ? (
              <>
                <p className="text-sm font-extrabold text-rose-400">Fleet Breached!</p>
                <p className="text-xs text-slate-300">Final Score: {score}</p>
              </>
            ) : (
              <p className="text-xs text-sky-300 font-semibold">Auto-fire engaged — drag or steer ship</p>
            )}
            <button
              type="button"
              onClick={() => (gameOver ? resetGame(true) : setRunning(true))}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Play className="w-4 h-4" />
              {gameOver ? 'Play Again' : score > 0 ? 'Resume' : 'Launch Fighter'}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onTouchStart={() => (ref.current.holdDir = -1)}
          onTouchEnd={() => (ref.current.holdDir = 0)}
          onMouseDown={() => (ref.current.holdDir = -1)}
          onMouseUp={() => (ref.current.holdDir = 0)}
          onMouseLeave={() => (ref.current.holdDir = 0)}
          className="flex-1 h-12 rounded-xl bg-slate-800 active:bg-sky-600 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1"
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
          className="flex-1 h-12 rounded-xl bg-slate-800 active:bg-sky-600 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1"
        >
          Right <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
