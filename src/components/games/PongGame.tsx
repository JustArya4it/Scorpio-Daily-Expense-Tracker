import React, { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { playGameOverSound, playGameScoreSound, playGameWinSound } from '../../utils/soundEffects';

export const PongGame: React.FC = () => {
  const { recordGameHighScore } = useDatabase();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'ai' | '2p'>('ai');
  const [running, setRunning] = useState(false);
  const [scores, setScores] = useState<[number, number]>([0, 0]); // [top, bottom]
  const [rally, setRally] = useState(0);
  const [winner, setWinner] = useState<string | null>(null);

  const stateRef = useRef({
    topX: 115,
    botX: 115,
    paddleW: 70,
    paddleH: 10,
    ballX: 150,
    ballY: 190,
    vx: 2.8,
    vy: 3.5,
    topScore: 0,
    botScore: 0,
    rally: 0
  });

  const resetMatch = (startNow: boolean) => {
    stateRef.current = {
      topX: 115,
      botX: 115,
      paddleW: 70,
      paddleH: 10,
      ballX: 150,
      ballY: 190,
      vx: (Math.random() > 0.5 ? 1 : -1) * 2.7,
      vy: 3.4,
      topScore: 0,
      botScore: 0,
      rally: 0
    };
    setScores([0, 0]);
    setRally(0);
    setWinner(null);
    setRunning(startNow);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const s = stateRef.current;
      const W = canvas.width;
      const H = canvas.height;

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, W, H);

      // Center court dashed line
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Top Paddle
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(s.topX, 14, s.paddleW, s.paddleH);

      // Bottom Paddle
      ctx.fillStyle = '#10b981';
      ctx.fillRect(s.botX, H - 24, s.paddleW, s.paddleH);

      // Ball
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.ballX, s.ballY, 6, 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = () => {
      if (running && !winner) {
        const s = stateRef.current;
        const W = canvas.width;
        const H = canvas.height;

        if (mode === 'ai') {
          const targetX = s.ballX - s.paddleW / 2;
          const diff = targetX - s.topX;
          s.topX += Math.max(-3.1, Math.min(3.1, diff * 0.14));
          s.topX = Math.max(4, Math.min(W - s.paddleW - 4, s.topX));
        }

        s.ballX += s.vx;
        s.ballY += s.vy;

        if (s.ballX <= 6 || s.ballX >= W - 6) {
          s.vx *= -1;
          s.ballX = Math.max(6, Math.min(W - 6, s.ballX));
        }

        // Bottom paddle collision
        if (s.vy > 0 && s.ballY >= H - 30 && s.ballY <= H - 16) {
          if (s.ballX >= s.botX - 6 && s.ballX <= s.botX + s.paddleW + 6) {
            const hitOffset = (s.ballX - (s.botX + s.paddleW / 2)) / (s.paddleW / 2);
            s.vx = hitOffset * 4.2;
            s.vy = -Math.min(6.4, Math.abs(s.vy) * 1.04);
            s.ballY = H - 31;
            s.rally += 1;
            setRally(s.rally);
            recordGameHighScore('pong', s.rally, 'max');
            playGameScoreSound();
          }
        }

        // Top paddle collision
        if (s.vy < 0 && s.ballY <= 30 && s.ballY >= 16) {
          if (s.ballX >= s.topX - 6 && s.ballX <= s.topX + s.paddleW + 6) {
            const hitOffset = (s.ballX - (s.topX + s.paddleW / 2)) / (s.paddleW / 2);
            s.vx = hitOffset * 4.2;
            s.vy = Math.min(6.4, Math.abs(s.vy) * 1.04);
            s.ballY = 31;
            s.rally += 1;
            setRally(s.rally);
            recordGameHighScore('pong', s.rally, 'max');
            playGameScoreSound();
          }
        }

        // Scoring
        if (s.ballY < 0 || s.ballY > H) {
          if (s.ballY < 0) s.botScore += 1;
          else s.topScore += 1;
          s.rally = 0;
          setRally(0);
          setScores([s.topScore, s.botScore]);

          if (s.botScore >= 7 || s.topScore >= 7) {
            const botWon = s.botScore >= 7;
            setWinner(botWon ? (mode === 'ai' ? 'You Win!' : 'Bottom Player Wins!') : mode === 'ai' ? 'AI Wins' : 'Top Player Wins!');
            setRunning(false);
            if (botWon) playGameWinSound();
            else playGameOverSound();
          } else {
            s.ballX = W / 2;
            s.ballY = H / 2;
            s.vx = (Math.random() > 0.5 ? 1 : -1) * 2.7;
            s.vy = s.ballY > 0 ? 3.3 : -3.3;
          }
        }
      }

      draw();
      rafId = window.requestAnimationFrame(tick);
    };

    draw();
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [running, mode, winner, recordGameHighScore]);

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const s = stateRef.current;

    const movePaddleAt = (clientX: number, clientY: number) => {
      const x = ((clientX - rect.left) / rect.width) * canvas.width;
      const y = ((clientY - rect.top) / rect.height) * canvas.height;
      const clampedX = Math.max(4, Math.min(canvas.width - s.paddleW - 4, x - s.paddleW / 2));
      if (mode === '2p' && y < canvas.height / 2) {
        s.topX = clampedX;
      } else {
        s.botX = clampedX;
      }
    };

    if ('touches' in e) {
      for (let i = 0; i < e.touches.length; i++) {
        movePaddleAt(e.touches[i].clientX, e.touches[i].clientY);
      }
    } else if (e.buttons === 1) {
      movePaddleAt(e.clientX, e.clientY);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800">
        <button
          type="button"
          onClick={() => {
            setMode('ai');
            resetMatch(false);
          }}
          className={`py-1.5 rounded-lg text-xs font-bold transition ${
            mode === 'ai' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Solo vs AI
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('2p');
            resetMatch(false);
          }}
          className={`py-1.5 rounded-lg text-xs font-bold transition ${
            mode === '2p' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          2P Split-Touch
        </button>
      </div>

      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
        <span className="font-bold text-amber-400">
          {mode === 'ai' ? 'AI' : 'Top'}: {scores[0]}
        </span>
        <span className="font-bold text-slate-300">
          {winner || `Rally: ${rally} • First to 7`}
        </span>
        <span className="font-bold text-emerald-400">
          {mode === 'ai' ? 'You' : 'Bottom'}: {scores[1]}
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-[320px] rounded-2xl overflow-hidden border-2 border-slate-700 bg-slate-950 touch-none">
        <canvas
          ref={canvasRef}
          width={300}
          height={380}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
          onMouseMove={handleTouchMove}
          onMouseDown={handleTouchMove}
          className="w-full h-auto block cursor-pointer"
        />

        {!running && (
          <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-3 p-4 text-center">
            {winner && <p className="text-lg font-black text-emerald-400">{winner}</p>}
            <p className="text-xs text-slate-300">
              {mode === '2p'
                ? 'Drag top half & bottom half of court to move paddles'
                : 'Drag anywhere on court to move your bottom paddle'}
            </p>
            <button
              type="button"
              onClick={() => resetMatch(true)}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg"
            >
              <Play className="w-4 h-4" />
              {winner ? 'Play Again' : 'Start Rally'}
            </button>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => resetMatch(false)}
          className="min-h-[38px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>
    </div>
  );
};
