import React, { useEffect, useMemo, useRef } from 'react';
import type { DeviceParallax } from '../../../hooks/useDeviceParallax';
import type { SeasonKind, TimeOfDay, WeatherKind } from '../../../utils/weatherAtmosphere';

interface WeatherLayerProps {
  weather: WeatherKind | null;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm?: number | null;
  parallax: DeviceParallax;
  season?: SeasonKind;
  timeOfDay?: TimeOfDay;
}

interface DropSpec {
  left: number;
  w: number;
  h: number;
  alpha: number;
  dur: number;
  delay: number;
}

interface FlakeSpec {
  left: number;
  size: number;
  sway: number;
  dur: number;
  delay: number;
}

export const WeatherLayer: React.FC<WeatherLayerProps> = ({
  weather,
  temperatureC,
  windSpeedKmh,
  windDirectionDeg,
  precipitationMm = null,
  parallax,
  season = 'hemanta',
  timeOfDay = 'afternoon',
}) => {
  // Signed horizontal wind: positive = left-to-right, negative = right-to-left
  const windMag = windSpeedKmh !== null ? Math.min(35, Math.max(4, windSpeedKmh)) : 12;
  const dirRad = ((windDirectionDeg ?? 270) * Math.PI) / 180;
  const windSign = Math.sin(dirRad) <= 0 ? 1 : -1;
  const signedWind = windSign * windMag + parallax.x * 10;
  const windFactor = Math.max(0.45, Math.min(2.2, windMag / 12));

  const isHeavyRain =
    weather === 'thunder-rain' || (precipitationMm !== null && precipitationMm > 5);
  const showRain = weather === 'rain' || weather === 'thunder-rain';
  const showThunder = weather === 'thunder' || weather === 'thunder-rain';
  const showClouds =
    weather === 'cloudy' || weather === 'fog' || showRain || showThunder || weather === 'snow';
  const darkClouds = showRain || showThunder;

  const rainTiltDeg = Math.max(-28, Math.min(28, -signedWind * 0.85));
  const rainDxPx = Math.round(signedWind * 3.0);

  const raindrops = useMemo<DropSpec[]>(() => {
    const scale = isHeavyRain ? 1.4 : precipitationMm !== null && precipitationMm < 1 ? 0.65 : 1;
    const layers = [
      { count: Math.round(9 * scale), w: 1, h: 14, durMin: 0.95, durVar: 0.3, alpha: 0.35 },
      { count: Math.round(8 * scale), w: 1.5, h: 20, durMin: 0.68, durVar: 0.25, alpha: 0.65 },
      { count: Math.round(5 * scale), w: 2, h: 26, durMin: 0.48, durVar: 0.16, alpha: 0.88 },
    ];
    const out: DropSpec[] = [];
    for (const L of layers) {
      for (let i = 0; i < L.count; i++) {
        out.push({
          left: Math.round(Math.random() * 100),
          w: L.w,
          h: L.h,
          alpha: L.alpha,
          dur: +(L.durMin + Math.random() * L.durVar).toFixed(2),
          delay: +(Math.random() * 1.6).toFixed(2),
        });
      }
    }
    return out;
  }, [isHeavyRain, precipitationMm]);

  const snowCount =
    temperatureC === null ? 18 : temperatureC <= -8 ? 34 : temperatureC < 0 ? 22 : 10;

  const snowflakes = useMemo<FlakeSpec[]>(
    () =>
      Array.from({ length: snowCount }, () => ({
        left: Math.round(Math.random() * 100),
        size: (snowCount >= 30 ? 2.5 : 2) + Math.random() * 3.2,
        sway: Math.round(Math.random() * 16 - 8),
        dur: +(3.8 + Math.random() * 2.8).toFixed(2),
        delay: +(Math.random() * 4).toFixed(2),
      })),
    [snowCount]
  );

  const frostSpots = useMemo(
    () =>
      Array.from({ length: 12 }, () => ({
        left: Math.round(6 + Math.random() * 88),
        top: Math.round(8 + Math.random() * 78),
        size: 1.5 + Math.random() * 2.5,
        dur: +(2.8 + Math.random() * 3).toFixed(2),
        delay: +(Math.random() * 4).toFixed(2),
      })),
    []
  );

  const isNight = timeOfDay === 'night';
  const isNightRef = useRef(isNight);
  useEffect(() => {
    isNightRef.current = isNight;
  }, [isNight]);

  const showSeasonCanvas =
    (season === 'vasanta' || season === 'grishma' || season === 'varsha' || season === 'sharad') &&
    weather !== 'snow';
  const seasonCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!showSeasonCanvas) return;
    const canvas = seasonCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth || 360;
    const H = canvas.clientHeight || 200;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    const windDir = signedWind >= 0 ? 1 : -1;
    let raf = 0;
    let t = 0;

    if (season === 'vasanta') {
      // Pre-render one detailed mustard (sarson) plant onto an offscreen canvas for 60fps
      const sprite = document.createElement('canvas');
      sprite.width = 140;
      sprite.height = 170;
      const sc = sprite.getContext('2d');
      if (sc) {
        const cx = 70;
        const baseY = 166;
        const h = 128;
        const topY = baseY - h;

        const drawFloret = (x: number, y: number, r: number, rot: number, col: string) => {
          sc.save();
          sc.translate(x, y);
          sc.rotate(rot);
          sc.fillStyle = col;
          for (let i = 0; i < 4; i++) {
            sc.save();
            sc.rotate((i * Math.PI) / 2);
            sc.beginPath();
            sc.ellipse(0, -r * 0.72, r * 0.42, r * 0.62, 0, 0, Math.PI * 2);
            sc.fill();
            sc.restore();
          }
          sc.fillStyle = '#ca8a04';
          sc.beginPath();
          sc.arc(0, 0, r * 0.25, 0, Math.PI * 2);
          sc.fill();
          sc.restore();
        };

        const drawRaceme = (rx: number, ry: number, s: number) => {
          const offs: Array<[number, number, number, string]> = [
            [0, -14, 0.9, '#fef08a'],
            [-8, -7, 0.95, '#fde047'],
            [8, -7, 0.95, '#facc15'],
            [-5, 2, 1, '#facc15'],
            [6, 3, 1, '#fde047'],
            [0, -2, 1.05, '#fef08a'],
            [-1, 10, 0.9, '#eab308'],
          ];
          for (const [ox, oy, k, col] of offs) {
            drawFloret(rx + ox * s, ry + oy * s, 5.2 * s * k, ox * 0.08, col);
          }
        };

        const drawLeaf = (x: number, y: number, dir: number, len: number) => {
          sc.save();
          sc.translate(x, y);
          sc.scale(dir, 1);
          sc.rotate(-0.42);
          sc.fillStyle = '#15803d';
          sc.strokeStyle = '#14532d';
          sc.lineWidth = 0.85;
          sc.beginPath();
          sc.moveTo(0, 0);
          sc.quadraticCurveTo(len * 0.18, -len * 0.18, len * 0.34, -len * 0.1);
          sc.quadraticCurveTo(len * 0.52, -len * 0.28, len * 0.72, -len * 0.16);
          sc.quadraticCurveTo(len * 0.88, -len * 0.22, len, 0);
          sc.quadraticCurveTo(len * 0.86, len * 0.2, len * 0.68, len * 0.13);
          sc.quadraticCurveTo(len * 0.48, len * 0.26, len * 0.3, len * 0.1);
          sc.quadraticCurveTo(len * 0.15, len * 0.15, 0, 0);
          sc.closePath();
          sc.fill();
          sc.stroke();
          sc.strokeStyle = '#4ade80';
          sc.lineWidth = 0.75;
          sc.beginPath();
          sc.moveTo(1, 0);
          sc.lineTo(len * 0.9, 0);
          sc.moveTo(len * 0.35, 0);
          sc.lineTo(len * 0.52, -len * 0.13);
          sc.moveTo(len * 0.35, 0);
          sc.lineTo(len * 0.5, len * 0.12);
          sc.stroke();
          sc.restore();
        };

        // Main stem
        sc.strokeStyle = '#16a34a';
        sc.lineWidth = 3;
        sc.lineCap = 'round';
        sc.beginPath();
        sc.moveTo(cx, baseY);
        sc.lineTo(cx, topY);
        sc.stroke();

        // Lower scalloped lobed leaves only
        drawLeaf(cx - 1, baseY - 14, -1, 42);
        drawLeaf(cx + 1, baseY - 22, 1, 40);
        drawLeaf(cx - 1, baseY - 38, -1, 34);
        drawLeaf(cx + 1, baseY - 46, 1, 30);

        // Compact branching shoots (clean & leaf-free)
        const brs = [
          { f: 0.36, dx: -26, dy: -52, rs: 0.8 },
          { f: 0.44, dx: 27, dy: -48, rs: 0.8 },
          { f: 0.62, dx: -16, dy: -42, rs: 0.7 },
          { f: 0.68, dx: 17, dy: -40, rs: 0.7 },
        ];
        sc.strokeStyle = '#22c55e';
        sc.lineWidth = 2;
        for (const b of brs) {
          const by = baseY - h * b.f;
          const tx = cx + b.dx;
          const ty = by + b.dy;
          sc.beginPath();
          sc.moveTo(cx, by);
          sc.quadraticCurveTo(cx + b.dx * 0.35, by - 10, tx, ty);
          sc.stroke();
          drawRaceme(tx, ty, b.rs);
        }
        drawRaceme(cx, topY, 0.98);
      }

      const plants = [
        ...Array.from({ length: 18 }, (_, i) => ({
          x: 10 + i * ((W - 20) / 17),
          baseY: H - 2,
          sc: 0.28 + (i % 2) * 0.04,
          phase: i * 0.7,
        })),
        ...Array.from({ length: 10 }, (_, i) => ({
          x: 14 + i * ((W - 28) / 9),
          baseY: H + 2,
          sc: 0.42 + (i % 2) * 0.05,
          phase: i * 1.1 + 2,
        })),
      ];

      const palette = ['#fde047', '#facc15', '#fef08a', '#fbbf24', '#fef9c3', '#ffffff'];
      const petals = Array.from({ length: 16 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 3.5 + Math.random() * 3.2,
        vx: windDir * (0.16 + Math.random() * 0.22) * windFactor,
        vy: 0.22 + Math.random() * 0.24,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.035,
        angle: Math.random() * Math.PI * 2,
        drag: 0.35 + Math.random() * 0.65,
        color: palette[Math.floor(Math.random() * palette.length)],
      }));

      type Pollinator = {
        x: number;
        y: number;
        vx: number;
        phase: number;
        size: number;
        color: string;
        mode: 'fly' | 'rest' | 'leaving' | 'gone';
        target: { x: number; y: number } | null;
        timer: number;
      };

      const butterflies: Pollinator[] = ['#fbbf24', '#38bdf8', '#f472b6'].map((color, i) => ({
        x: 40 + i * (W / 3),
        y: 50 + Math.random() * 60,
        vx: 0.6,
        phase: Math.random() * Math.PI * 2,
        size: 5.5 + Math.random() * 2,
        color,
        mode: isNightRef.current ? 'gone' : 'fly',
        target: null,
        timer: 120,
      }));
      const bees: Pollinator[] = [0, 1].map(i => ({
        x: i === 0 ? W * 0.28 : W * 0.72,
        y: 60 + i * 25,
        vx: 0.9,
        phase: Math.random() * Math.PI * 2,
        size: 4,
        color: '#facc15',
        mode: isNightRef.current ? 'gone' : 'fly',
        target: null,
        timer: 90,
      }));

      let gustX = -220;
      const tick = () => {
        const night = isNightRef.current;
        t += 0.02 * windFactor;
        gustX += windDir * 4.6 * windFactor;
        if (gustX > W + 220) gustX = -220;
        if (gustX < -220) gustX = W + 220;

        ctx.clearRect(0, 0, W, H);

        // Drifting golden petals scaled by live wind
        for (const p of petals) {
          const gust = Math.max(0, 1 - Math.abs(p.x - gustX) / 85) * p.drag;
          p.x += p.vx + Math.sin(t * 2 + p.phase) * 0.4 + windDir * gust * 1.2 * windFactor;
          p.y += p.vy - gust * 0.4 + Math.cos(t * 1.5 + p.phase) * 0.18;
          p.angle += p.spin + gust * 0.04;
          if (p.y > H + 12) {
            p.y = -10;
            p.x = Math.random() * W;
          }
          if (p.x > W + 14) p.x = -12;
          if (p.x < -14) p.x = W + 12;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = night ? 0.42 : 0.85;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(-p.r, 0);
          ctx.quadraticCurveTo(0, -p.r * 0.55, p.r, 0);
          ctx.quadraticCurveTo(0, p.r * 0.55, -p.r, 0);
          ctx.fill();
          ctx.restore();
        }

        // Fast offscreen-cached mustard plants leaning with live wind
        const targets: Array<{ x: number; y: number }> = [];
        for (const pl of plants) {
          const lean = (Math.sin(t * 1.2 + pl.phase) * 0.05 + windDir * 0.025 * windFactor) * 1.0;
          ctx.save();
          ctx.translate(pl.x, pl.baseY);
          ctx.rotate(lean);
          ctx.globalAlpha = night ? 0.48 : pl.sc < 0.36 ? 0.8 : 0.95;
          const dw = sprite.width * pl.sc;
          const dh = sprite.height * pl.sc;
          ctx.drawImage(sprite, -dw * 0.5, -dh, dw, dh);
          ctx.restore();
          targets.push({
            x: pl.x + Math.sin(lean) * 128 * pl.sc,
            y: pl.baseY - Math.cos(lean) * 128 * pl.sc,
          });
        }

        // Smooth entering / resting / leaving pollinators
        const step = (p: Pollinator, spd: number) => {
          if (night) {
            if (p.mode !== 'gone') {
              p.mode = 'leaving';
              const exitDir = p.x < W * 0.5 ? -1 : 1;
              p.vx = exitDir * spd * 1.45;
              p.x += p.vx;
              p.y += Math.sin(t * 4 + p.phase) * 0.3 - 0.12;
              if (p.x < -24 || p.x > W + 24) p.mode = 'gone';
            }
            return;
          }
          if (p.mode === 'gone' || p.mode === 'leaving') {
            p.x = Math.random() < 0.5 ? -18 : W + 18;
            p.y = 32 + Math.random() * (H * 0.5);
            p.mode = 'fly';
            p.target = targets[Math.floor(Math.random() * targets.length)];
          }
          if (!p.target) p.target = targets[Math.floor(Math.random() * targets.length)];
          if (p.mode === 'rest') {
            p.x += (p.target.x - p.x) * 0.2;
            p.y += (p.target.y - 4 - p.y) * 0.2;
            p.timer--;
            if (p.timer <= 0) {
              p.mode = 'fly';
              p.target = targets[Math.floor(Math.random() * targets.length)];
            }
          } else {
            const dx = p.target.x - p.x;
            const dy = p.target.y - 5 - p.y;
            const d = Math.hypot(dx, dy);
            if (d < 8) {
              p.mode = 'rest';
              p.timer = 90 + Math.floor(Math.random() * 140);
            } else {
              p.vx = (dx / d) * spd;
              p.x += p.vx + Math.sin(t * 4 + p.phase) * 0.25;
              p.y += (dy / d) * spd + Math.cos(t * 3 + p.phase) * 0.2;
            }
          }
        };

        for (const b of butterflies) {
          step(b, 0.72);
          if (b.mode === 'gone') continue;
          const flap = 0.3 + 0.7 * Math.abs(Math.sin(t * (b.mode === 'rest' ? 2.5 : 9) + b.phase));
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.scale(b.vx >= 0 ? 1 : -1, 1);
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.ellipse(-1, -b.size * 0.45 * flap, b.size * 0.65, b.size * 0.45 * flap, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(-1, b.size * 0.32 * flap, b.size * 0.45, b.size * 0.28 * flap, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.ellipse(0, 0, b.size * 0.5, 1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        for (const bee of bees) {
          step(bee, 1.05);
          if (bee.mode === 'gone') continue;
          const wing = 0.35 + 0.65 * Math.abs(Math.sin(t * (bee.mode === 'rest' ? 7 : 28) + bee.phase));
          ctx.save();
          ctx.translate(bee.x, bee.y);
          ctx.scale(bee.vx >= 0 ? 1 : -1, 1);
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath();
          ctx.ellipse(-1, -3 * wing, 3, 2 * wing, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4, 2.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(-1.6, -2.1, 1.2, 4.2);
          ctx.fillRect(0.6, -1.9, 1.1, 3.8);
          ctx.restore();
        }
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    } else if (season === 'grishma') {
      const motes = Array.from({ length: 18 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1 + Math.random() * 2,
        vy: -(0.18 + Math.random() * 0.25),
        phase: Math.random() * Math.PI * 2,
      }));
      const birds = ['gull', 'hawk', 'swift', 'gull'].map(type => {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const baseSpd = type === 'swift' ? 0.7 : type === 'hawk' ? 0.25 : 0.4;
        return {
          type,
          dir,
          mode: isNightRef.current ? 'gone' : 'fly',
          x: Math.random() * W,
          y: 22 + Math.random() * H * 0.5,
          baseSpd,
          vx: dir * baseSpd,
          phase: Math.random() * Math.PI * 2,
          s: type === 'hawk' ? 7 : type === 'swift' ? 3.2 : 4.5,
        };
      });
      const heatScale =
        temperatureC === null ? 0.85 : Math.max(0.25, Math.min(1.2, (temperatureC - 26) / 14));

      const tick = () => {
        const night = isNightRef.current;
        t += 0.02;
        ctx.clearRect(0, 0, W, H);
        if (!night) {
          for (const m of motes) {
            m.y += m.vy * heatScale;
            if (m.y < -8) {
              m.y = H + 6;
              m.x = Math.random() * W;
            }
            ctx.fillStyle = `rgba(254,240,138,${(
              (0.2 + 0.28 * Math.abs(Math.sin(t * 1.8 + m.phase))) *
              heatScale
            ).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.strokeStyle = night ? 'rgba(226,232,240,0.45)' : 'rgba(15,23,42,0.45)';
        for (const b of birds) {
          if (night) {
            if (b.mode !== 'gone') {
              b.mode = 'leaving';
              const exitDir = b.x < W * 0.5 ? -1 : 1;
              b.vx = exitDir * b.baseSpd * 1.8;
              b.x += b.vx;
              if (b.x < -28 || b.x > W + 28) b.mode = 'gone';
            }
          } else {
            if (b.mode === 'gone' || b.mode === 'leaving') {
              b.dir = Math.random() < 0.5 ? 1 : -1;
              b.x = b.dir > 0 ? -22 : W + 22;
              b.y = 22 + Math.random() * H * 0.5;
              b.vx = b.dir * b.baseSpd;
              b.mode = 'fly';
            }
            b.x += b.vx;
            if (b.x > W + 24 || b.x < -24) {
              b.dir = Math.random() < 0.5 ? 1 : -1;
              b.x = b.dir > 0 ? -20 : W + 20;
              b.vx = b.dir * b.baseSpd;
            }
          }
          if (b.mode === 'gone') continue;
          const flap =
            Math.sin(t * (b.type === 'swift' ? 12 : b.type === 'hawk' ? 2.2 : 5.5) + b.phase) *
            b.s *
            0.4;
          ctx.lineWidth = b.type === 'hawk' ? 1.5 : 1.1;
          ctx.beginPath();
          ctx.moveTo(b.x - b.s, b.y + flap);
          ctx.quadraticCurveTo(b.x - b.s * 0.4, b.y - b.s * 0.35, b.x, b.y);
          ctx.quadraticCurveTo(b.x + b.s * 0.4, b.y - b.s * 0.35, b.x + b.s, b.y + flap);
          ctx.stroke();
        }
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    } else if (season === 'varsha') {
      const pads = [0.14, 0.36, 0.62, 0.84].map((fx, i) => ({
        x: W * fx,
        y: H - 11 - (i % 2) * 5,
        r: 15 + (i % 2) * 3.5,
        hasFlower: i === 1 || i === 3,
        phase: i * 1.4,
      }));
      const frogs = [0, 1].map(i => ({
        padIdx: i === 0 ? 0 : 2,
        fromIdx: 0,
        toIdx: 0,
        mode: 'sit' as 'sit' | 'jump' | 'swim',
        p: 0,
        timer: 110 + i * 70,
        x: pads[i === 0 ? 0 : 2].x,
        y: pads[i === 0 ? 0 : 2].y - 3,
      }));
      const ripples = Array.from({ length: 5 }, (_, i) => ({
        x: 30 + Math.random() * (W - 60),
        y: H - 12 - Math.random() * 14,
        p: i * 0.2,
      }));

      const tick = () => {
        const night = isNightRef.current;
        t += 0.025;
        ctx.clearRect(0, 0, W, H);
        // Subtle water ripples (scaled by precipitation)
        for (const r of ripples) {
          r.p += 0.015;
          if (r.p > 1) {
            r.p = 0;
            r.x = 28 + Math.random() * (W - 56);
          }
          ctx.strokeStyle = `rgba(204,251,241,${((1 - r.p) * 0.32).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(r.x, r.y, 3 + r.p * 20, 1 + r.p * 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Lotus pads & blooming pink lotus flowers
        for (const pad of pads) {
          const bob = Math.sin(t * 1.6 + pad.phase) * 1.3;
          ctx.save();
          ctx.translate(pad.x, pad.y + bob);
          ctx.fillStyle = night ? 'rgba(20,83,45,0.72)' : '#15803d';
          ctx.beginPath();
          ctx.ellipse(0, 0, pad.r, pad.r * 0.32, 0, 0.22, Math.PI * 2 - 0.12);
          ctx.lineTo(0, 0);
          ctx.closePath();
          ctx.fill();
          if (pad.hasFlower) {
            ctx.fillStyle = night ? 'rgba(244,114,182,0.65)' : '#f472b6';
            for (let k = -2; k <= 2; k++) {
              ctx.save();
              ctx.translate(k * 2.8, -3.5);
              ctx.rotate(k * 0.32);
              ctx.beginPath();
              ctx.ellipse(0, -3.5, 2.4, 5.2, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.arc(0, -4.5, 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        // Frogs: sit, jump, or swim slowly between lotus pads
        for (const f of frogs) {
          if (f.mode === 'sit') {
            const pad = pads[f.padIdx];
            const bob = Math.sin(t * 1.6 + pad.phase) * 1.3;
            f.x = pad.x + (f.padIdx % 2 === 0 ? 0 : -5);
            f.y = pad.y + bob - 3;
            f.timer--;
            if (f.timer <= 0) {
              let next = Math.floor(Math.random() * pads.length);
              if (next === f.padIdx) next = (next + 1) % pads.length;
              f.fromIdx = f.padIdx;
              f.toIdx = next;
              f.mode = Math.random() < 0.5 ? 'jump' : 'swim';
              f.p = 0;
            }
          } else if (f.mode === 'swim') {
            f.p += 0.0045;
            const a = pads[f.fromIdx];
            const b = pads[f.toIdx];
            f.x = a.x + (b.x - a.x) * f.p;
            f.y = a.y + (b.y - a.y) * f.p + Math.sin(t * 3.5 + f.fromIdx) * 1.1;
            if (Math.random() < 0.06) {
              const r = ripples[Math.floor(Math.random() * ripples.length)];
              r.x = f.x;
              r.y = f.y + 2;
              r.p = 0.1;
            }
            if (f.p >= 1) {
              f.padIdx = f.toIdx;
              f.mode = 'sit';
              f.timer = 110 + Math.floor(Math.random() * 160);
            }
          } else {
            f.p += 0.032;
            const a = pads[f.fromIdx];
            const b = pads[f.toIdx];
            f.x = a.x + (b.x - a.x) * f.p;
            f.y = a.y + (b.y - a.y) * f.p - Math.sin(f.p * Math.PI) * 34 - 3;
            if (f.p >= 1) {
              f.padIdx = f.toIdx;
              f.mode = 'sit';
              f.timer = 110 + Math.floor(Math.random() * 160);
              ripples[0].x = pads[f.padIdx].x;
              ripples[0].y = pads[f.padIdx].y;
              ripples[0].p = 0;
            }
          }
          ctx.save();
          ctx.translate(f.x, f.y);
          ctx.fillStyle = night ? '#4ade80' : '#22c55e';
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.2, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-1.8, -2.1, 0.8, 0, Math.PI * 2);
          ctx.arc(1.8, -2.1, 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    } else if (season === 'sharad') {
      const colors = ['#f59e0b', '#d97706', '#b45309', '#c2410c', '#a16207'];
      const leaves = Array.from({ length: 16 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 5 + Math.random() * 4,
        vx: windDir * (0.2 + Math.random() * 0.25) * windFactor,
        vy: 0.3 + Math.random() * 0.3,
        phase: Math.random() * Math.PI * 2,
        angle: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
      }));
      const tick = () => {
        t += 0.02 * windFactor;
        ctx.clearRect(0, 0, W, H);
        for (const l of leaves) {
          l.x += l.vx + Math.sin(t * 2 + l.phase) * 0.45;
          l.y += l.vy;
          l.angle += 0.025;
          if (l.y > H + 12) {
            l.y = -10;
            l.x = Math.random() * W;
          }
          if (l.x > W + 14) l.x = -12;
          if (l.x < -14) l.x = W + 12;
          ctx.save();
          ctx.translate(l.x, l.y);
          ctx.rotate(l.angle);
          ctx.fillStyle = l.color;
          ctx.beginPath();
          ctx.moveTo(-l.r, 0);
          ctx.quadraticCurveTo(0, -l.r * 0.65, l.r, 0);
          ctx.quadraticCurveTo(0, l.r * 0.65, -l.r, 0);
          ctx.fill();
          ctx.restore();
        }
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    }

    return () => window.cancelAnimationFrame(raf);
  }, [showSeasonCanvas, season, signedWind, windFactor, temperatureC]);

  const cloudSpeedSec = Math.max(10, 38 - Math.abs(signedWind) * 0.85);
  const cloudAnim = signedWind >= 0 ? 'atmosCloudDriftR' : 'atmosCloudDriftL';
  const offsetX = Math.round(parallax.x * 12);
  const offsetY = Math.round(parallax.y * 6);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-[1]"
      style={{ transform: `translate3d(${offsetX}px, ${offsetY}px, 0)` }}
    >
      {/* Drifting wind-driven clouds */}
      {showClouds && (
        <>
          <div
            className={`atmos-anim absolute top-[4%] w-48 h-12 rounded-full blur-xl ${
              darkClouds ? 'bg-slate-900/50' : 'bg-white/25'
            }`}
            style={{ animation: `${cloudAnim} ${cloudSpeedSec.toFixed(1)}s linear -3s infinite` }}
          />
          <div
            className={`atmos-anim absolute top-[16%] w-60 h-14 rounded-full blur-xl ${
              darkClouds ? 'bg-slate-900/45' : 'bg-white/20'
            }`}
            style={{
              animation: `${cloudAnim} ${(cloudSpeedSec * 1.25).toFixed(1)}s linear -11s infinite`,
            }}
          />
        </>
      )}

      {/* Fog mist */}
      {weather === 'fog' && (
        <div
          className="atmos-anim absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-200/45 via-slate-300/20 to-transparent blur-xl"
          style={{ animation: 'atmosPulse 6.5s ease-in-out infinite' }}
        />
      )}

      {/* Lightning (works for dry thunder AND thunder+rain) */}
      {showThunder && (
        <>
          <div
            className="atmos-anim absolute inset-0 bg-indigo-100"
            style={{ animation: 'atmosFlash 6.5s ease-in-out infinite' }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="atmos-anim absolute top-0 left-[56%] w-24 h-full drop-shadow-[0_0_10px_rgba(224,231,255,0.95)]"
            style={{ animation: 'atmosBolt 6.5s ease-in-out infinite' }}
          >
            <path
              d="M52 0 L44 26 L54 28 L39 58 L50 60 L34 95"
              fill="none"
              stroke="#f8fafc"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M44 26 L30 42 M39 58 L26 70"
              fill="none"
              stroke="#e0e7ff"
              strokeWidth="1.2"
            />
          </svg>
        </>
      )}

      {/* 3-depth wind-tilted rain */}
      {showRain &&
        raindrops.map((r, i) => (
          <span
            key={i}
            className="atmos-anim absolute rounded-full bg-sky-200"
            style={
              {
                left: `${r.left}%`,
                top: '-28px',
                width: `${r.w}px`,
                height: `${r.h}px`,
                '--tilt': `${rainTiltDeg.toFixed(1)}deg`,
                '--dx': `${rainDxPx}px`,
                '--alpha': String(r.alpha),
                animation: `atmosRainFall ${r.dur}s linear ${r.delay}s infinite`,
              } as React.CSSProperties
            }
          />
        ))}

      {/* Temperature-scaled snow */}
      {weather === 'snow' &&
        snowflakes.map((f, i) => (
          <span
            key={i}
            className="atmos-anim absolute rounded-full bg-white/90 shadow-[0_0_4px_rgba(255,255,255,0.8)]"
            style={
              {
                left: `${f.left}%`,
                top: '-12px',
                width: `${f.size}px`,
                height: `${f.size}px`,
                '--sway': `${Math.round(signedWind * 0.6 + f.sway)}px`,
                animation: `atmosSnowFall ${f.dur}s linear ${f.delay}s infinite`,
              } as React.CSSProperties
            }
          />
        ))}

      {/* Hemanta & Shishira subtle ambient layers */}
      {season === 'hemanta' && (
        <div
          className="atmos-anim absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-indigo-200/18 to-transparent blur-xl"
          style={{ animation: 'atmosPulse 6.5s ease-in-out infinite' }}
        />
      )}
      {season === 'shishira' && (
        <>
          <div
            className="atmos-anim absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-sky-100/22 to-transparent blur-xl"
            style={{ animation: 'atmosPulse 6s ease-in-out infinite' }}
          />
          {frostSpots.map((f, i) => (
            <span
              key={`frost-${i}`}
              className="atmos-anim absolute rounded-full bg-sky-100/80 shadow-[0_0_6px_rgba(224,242,254,0.85)]"
              style={{
                left: `${f.left}%`,
                top: `${f.top}%`,
                width: `${f.size}px`,
                height: `${f.size}px`,
                animation: `atmosTwinkle ${f.dur}s ease-in-out ${f.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {/* Offscreen-cached 60fps seasonal canvas (Vasanta, Grishma, Varsha, Sharad) */}
      {showSeasonCanvas && (
        <canvas
          ref={seasonCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      )}
    </div>
  );
};
