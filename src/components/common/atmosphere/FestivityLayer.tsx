import React, { useEffect, useMemo, useRef } from 'react';
import type { FestivalKind } from '../../../utils/weatherAtmosphere';

interface FestivityLayerProps {
  festival: FestivalKind;
  date: Date;
}

interface SparkleSpec {
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
}

function useSparkles(count: number): SparkleSpec[] {
  return useMemo(
    () =>
      Array.from({ length: count }, () => ({
        left: Math.round(6 + Math.random() * 88),
        top: Math.round(10 + Math.random() * 78),
        size: 2.5 + Math.random() * 3,
        delay: +(Math.random() * 3).toFixed(2),
        duration: +(2 + Math.random() * 2.5).toFixed(2),
      })),
    [count]
  );
}

export const FestivityLayer: React.FC<FestivityLayerProps> = ({ festival, date }) => {
  const dynamicRef = useRef<HTMLDivElement>(null);
  const sparkles = useSparkles(14);
  const confetti = useSparkles(18);

  // Randomized dynamic animations for Diwali sky shots, Holi gulal blooms, and Republic Day flypasts
  useEffect(() => {
    const container = dynamicRef.current;
    if (!container || !festival) return;
    container.innerHTML = '';

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let timer: number | null = null;
    const timeouts: number[] = [];
    let cancelled = false;

    const addTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timeouts.push(id);
      return id;
    };

    if (festival === 'diwali') {
      const palettes = [
        ['#fde047', '#fb923c', '#fff7ed'],
        ['#f472b6', '#fb7185', '#fef08a'],
        ['#34d399', '#fde047', '#ecfdf5'],
        ['#38bdf8', '#e0f2fe', '#c084fc'],
        ['#f59e0b', '#ef4444', '#fef3c7'],
        ['#c084fc', '#f472b6', '#fde047'],
      ];
      const types: Array<'peony' | 'double-ring' | 'willow' | 'extravagant'> = [
        'peony',
        'double-ring',
        'willow',
        'extravagant',
      ];

      const spawnBurst = (x: number, y: number, type: (typeof types)[number], pal: string[]) => {
        const host = document.createElement('div');
        host.className = 'absolute pointer-events-none';
        host.style.left = `${x}%`;
        host.style.top = `${y}%`;

        const rings = type === 'double-ring' ? 2 : 1;
        const count = type === 'extravagant' ? 30 : type === 'willow' ? 24 : 18;
        const baseR = type === 'extravagant' ? 42 : type === 'willow' ? 36 : 26;

        for (let r = 0; r < rings; r++) {
          const scale = r === 0 ? 1 : 0.55;
          for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.25 - 0.125);
            const jitter = type === 'double-ring' ? 0.96 : 0.4 + Math.random() * 0.75;
            const dist = baseR * scale * jitter;
            const tx = Math.cos(angle) * dist;
            const droop = type === 'willow' ? 22 : type === 'extravagant' ? 14 : 8;
            const ty = Math.sin(angle) * dist + droop;
            const dot = document.createElement('span');
            const c = pal[(i + r) % pal.length];
            const sz = type === 'extravagant' ? 3 + Math.random() * 2.2 : 2 + Math.random() * 2;
            dot.className = 'atmos-anim absolute rounded-full';
            dot.style.width = `${sz}px`;
            dot.style.height = `${sz}px`;
            dot.style.background = c;
            dot.style.boxShadow = `0 0 ${type === 'extravagant' ? 12 : 8}px ${c}`;
            dot.style.setProperty('--tx', `${tx.toFixed(1)}px`);
            dot.style.setProperty('--ty', `${ty.toFixed(1)}px`);
            dot.style.animation = 'atmosSkyShotBurst 2.15s cubic-bezier(0.16, 1, 0.3, 1) forwards';
            host.appendChild(dot);
          }
        }
        if (type === 'extravagant' || type === 'double-ring') {
          const core = document.createElement('span');
          core.className = 'atmos-anim absolute w-4 h-4 rounded-full bg-white blur-[2px]';
          core.style.setProperty('--tx', '0px');
          core.style.setProperty('--ty', '0px');
          core.style.animation = 'atmosSkyShotBurst 1.4s ease-out forwards';
          host.appendChild(core);
        }
        container.appendChild(host);
        addTimeout(() => host.remove(), 2250);
      };

      const launch = () => {
        if (cancelled) return;
        const salvo = Math.random() < 0.3 ? 2 + Math.floor(Math.random() * 2) : 1;
        for (let s = 0; s < salvo; s++) {
          addTimeout(() => {
            if (cancelled) return;
            const pal = palettes[Math.floor(Math.random() * palettes.length)];
            const type = types[Math.floor(Math.random() * types.length)];
            const x = 12 + Math.random() * 76;
            const y = 16 + Math.random() * 40;

            const trail = document.createElement('span');
            trail.className =
              'atmos-anim absolute w-[2px] h-9 rounded-full bg-gradient-to-t from-transparent to-amber-200';
            trail.style.left = `${x}%`;
            trail.style.top = `${y}%`;
            trail.style.animation = 'atmosRocketTrail 0.85s ease-out forwards';
            container.appendChild(trail);
            addTimeout(() => trail.remove(), 900);

            addTimeout(() => {
              if (!cancelled) spawnBurst(x, y, type, pal);
            }, 680 + Math.random() * 200);
          }, s * (280 + Math.random() * 320));
        }
        timer = addTimeout(launch, 1600 + Math.random() * 2200);
      };
      launch();
    } else if (festival === 'holi') {
      const colors = [
        '#ec4899',
        '#f43f5e',
        '#f59e0b',
        '#eab308',
        '#10b981',
        '#06b6d4',
        '#3b82f6',
        '#8b5cf6',
        '#a855f7',
        '#fb923c',
      ];
      const spawnSplash = () => {
        if (cancelled) return;
        const color = colors[Math.floor(Math.random() * colors.length)];
        const x = Math.random() * 100;
        const y = Math.random() * 100;
        const size = 56 + Math.random() * 68;

        const puff = document.createElement('span');
        puff.className = 'atmos-anim absolute rounded-full blur-2xl pointer-events-none';
        puff.style.left = `${x}%`;
        puff.style.top = `${y}%`;
        puff.style.width = `${size}px`;
        puff.style.height = `${size}px`;
        puff.style.background = color;
        puff.style.animation = 'atmosGulalBloom 2.8s ease-out forwards';
        container.appendChild(puff);
        addTimeout(() => puff.remove(), 2900);

        const dustHost = document.createElement('div');
        dustHost.className = 'absolute pointer-events-none';
        dustHost.style.left = `${x}%`;
        dustHost.style.top = `${y}%`;
        for (let i = 0; i < 6; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist = 22 + Math.random() * 40;
          const d = document.createElement('span');
          const sz = 14 + Math.random() * 18;
          d.className = 'atmos-anim absolute rounded-full blur-md';
          d.style.width = `${sz}px`;
          d.style.height = `${sz}px`;
          d.style.background = color;
          d.style.setProperty('--tx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
          d.style.setProperty('--ty', `${(Math.sin(angle) * dist).toFixed(1)}px`);
          d.style.animation = 'atmosGulalDust 3.2s ease-out forwards';
          dustHost.appendChild(d);
        }
        container.appendChild(dustHost);
        addTimeout(() => dustHost.remove(), 3300);

        timer = addTimeout(spawnSplash, 750 + Math.random() * 1200);
      };
      spawnSplash();
      spawnSplash();
    } else if (festival === 'republic-day') {
      const launchFlypast = () => {
        if (cancelled) return;
        const dur = 9 + Math.random() * 3;
        const isFive = Math.random() < 0.45;
        const isLR = Math.random() < 0.5;
        const jets = isFive
          ? [
              { trail: 'via-orange-400/80 to-orange-300', shadow: 'rgba(251,146,60,0.8)', pad: 'pl-0', w: 'w-44' },
              { trail: 'via-orange-300/75 to-amber-200', shadow: 'rgba(253,186,116,0.75)', pad: 'pl-4', w: 'w-40' },
              { trail: 'via-white/85 to-white', shadow: 'rgba(255,255,255,0.9)', pad: 'pl-8', w: 'w-52' },
              { trail: 'via-emerald-300/75 to-emerald-200', shadow: 'rgba(110,231,183,0.75)', pad: 'pl-4', w: 'w-40' },
              { trail: 'via-emerald-400/80 to-emerald-300', shadow: 'rgba(52,211,153,0.8)', pad: 'pl-0', w: 'w-44' },
            ]
          : [
              { trail: 'via-orange-400/85 to-orange-300', shadow: 'rgba(251,146,60,0.85)', pad: 'pl-0', w: 'w-44' },
              { trail: 'via-white/90 to-white', shadow: 'rgba(255,255,255,0.9)', pad: 'pl-6', w: 'w-48' },
              { trail: 'via-emerald-400/85 to-emerald-300', shadow: 'rgba(52,211,153,0.85)', pad: 'pl-0', w: 'w-44' },
            ];

        const group = document.createElement('div');
        group.className = 'atmos-anim absolute inset-x-0 flex flex-col gap-1 pointer-events-none';
        group.style.top = `${14 + Math.random() * 34}%`;
        group.style.animation = `${isLR ? 'atmosFlyLR' : 'atmosFlyRL'} ${dur.toFixed(
          1
        )}s cubic-bezier(0.25, 0.1, 0.25, 1) forwards`;
        group.innerHTML = jets
          .map(
            j => `
          <div class="flex items-center ${j.pad}">
            <div class="h-[2.5px] ${j.w} rounded-full bg-gradient-to-r from-transparent ${j.trail}" style="box-shadow:0 0 8px ${j.shadow};"></div>
            <svg class="w-4 h-3 -ml-1 text-white" viewBox="0 0 24 14" fill="currentColor">
              <path d="M1 7 L11 5.5 L15 1 L17 5.5 L23 7 L17 8.5 L15 13 L11 8.5 Z" />
            </svg>
          </div>`
          )
          .join('');
        container.appendChild(group);
        addTimeout(() => group.remove(), dur * 1000 + 250);
        timer = addTimeout(launchFlypast, 5200 + Math.random() * 3800);
      };
      launchFlypast();
    }

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      timeouts.forEach(id => window.clearTimeout(id));
      container.innerHTML = '';
    };
  }, [festival]);

  if (!festival) return null;

  const newYearNum = date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden z-[2]">
      {/* Diwali: golden glow + diya sparkles + floating lanterns + dynamic sky shots */}
      {festival === 'diwali' && (
        <>
          <div
            className="atmos-anim absolute -top-10 -right-10 w-52 h-52 rounded-full bg-amber-400/35 blur-3xl"
            style={{ animation: 'atmosPulse 5s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute -bottom-10 -left-10 w-44 h-44 rounded-full bg-orange-400/25 blur-3xl"
            style={{ animation: 'atmosPulse 5.5s ease-in-out -1.5s infinite' }}
          />
          {sparkles.map((p, i) => (
            <span
              key={i}
              className={`atmos-anim absolute rounded-full ${
                i % 2 === 0
                  ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.95)]'
                  : 'bg-yellow-200 shadow-[0_0_8px_rgba(254,240,138,0.9)]'
              }`}
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
              }}
            />
          ))}
          {[18, 52, 82].map((left, idx) => (
            <div
              key={left}
              className="atmos-anim absolute bottom-2 w-2.5 h-3.5 rounded-t-full rounded-b-sm bg-gradient-to-t from-orange-500 to-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.85)]"
              style={{
                left: `${left}%`,
                animation: `atmosFloatUp ${7.5 + idx * 1.4}s linear ${idx * 2.2}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {/* New Year: champagne glow + dynamic year watermark + falling confetti */}
      {festival === 'new-year' && (
        <>
          <div
            className="atmos-anim absolute -top-10 -left-10 w-52 h-52 rounded-full bg-amber-300/30 blur-3xl"
            style={{ animation: 'atmosPulse 5s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute -bottom-10 -right-10 w-52 h-52 rounded-full bg-violet-400/25 blur-3xl"
            style={{ animation: 'atmosPulse 5.5s ease-in-out -1.5s infinite' }}
          />
          <div className="absolute right-5 top-1/2 -translate-y-1/2 text-6xl font-black tracking-tighter text-white/10 select-none">
            {newYearNum}
          </div>
          {confetti.map((p, i) => {
            const colors = ['bg-amber-300/90', 'bg-slate-100/85', 'bg-rose-300/85', 'bg-sky-300/85'];
            return (
              <span
                key={i}
                className={`atmos-anim absolute rounded-sm ${colors[i % colors.length]}`}
                style={
                  {
                    left: `${p.left}%`,
                    top: '-16px',
                    width: `${3 + (i % 3)}px`,
                    height: `${6 + (i % 4)}px`,
                    '--tilt': `${-10 + (i % 5) * 4}deg`,
                    '--dx': `${-12 + (i % 5) * 6}px`,
                    '--alpha': '0.85',
                    animation: `atmosRainFall ${(3.2 + (i % 4) * 0.6).toFixed(1)}s linear ${p.delay}s infinite`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </>
      )}

      {/* Holi: subtle color dust (main random faded gulal blooms are in dynamicRef) */}
      {festival === 'holi' &&
        sparkles.slice(0, 10).map((p, i) => {
          const colors = [
            'bg-pink-300/75',
            'bg-amber-300/75',
            'bg-emerald-300/75',
            'bg-sky-300/75',
            'bg-violet-300/75',
          ];
          return (
            <span
              key={i}
              className={`atmos-anim absolute rounded-full ${colors[i % colors.length]}`}
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
              }}
            />
          );
        })}

      {/* North Indian Navratri: sindoor & marigold glow + diya sparkles + animated Rangoli */}
      {festival === 'navratri' && (
        <>
          <div
            className="atmos-anim absolute -top-12 -right-12 w-56 h-56 rounded-full bg-red-600/30 blur-3xl"
            style={{ animation: 'atmosPulse 5.2s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute -bottom-12 -left-10 w-52 h-52 rounded-full bg-amber-400/30 blur-3xl"
            style={{ animation: 'atmosPulse 5.8s ease-in-out -1.8s infinite' }}
          />
          <div className="absolute -bottom-10 -right-10 w-40 h-40 opacity-55">
            <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]">
              <g
                className="atmos-anim"
                style={{ transformOrigin: '60px 60px', animation: 'atmosSpinSlow 55s linear infinite reverse' }}
              >
                <circle cx="60" cy="60" r="54" fill="none" stroke="#fde68a" strokeWidth="1" strokeDasharray="2.5 3.5" opacity="0.85" />
                <circle cx="60" cy="60" r="47" fill="none" stroke="#fb923c" strokeWidth="0.9" opacity="0.7" />
                <g fill="#ef4444" fillOpacity="0.5" stroke="#fde68a" strokeWidth="0.8">
                  {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
                    <path key={deg} d="M60 8 Q68 24 60 36 Q52 24 60 8 Z" transform={`rotate(${deg} 60 60)`} />
                  ))}
                </g>
              </g>
              <g
                className="atmos-anim"
                style={{ transformOrigin: '60px 60px', animation: 'atmosSpinSlow 40s linear infinite' }}
              >
                <g fill="#f59e0b" fillOpacity="0.65" stroke="#fef3c7" strokeWidth="0.7">
                  {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map(deg => (
                    <path key={deg} d="M60 22 Q67 36 60 46 Q53 36 60 22 Z" transform={`rotate(${deg} 60 60)`} />
                  ))}
                </g>
                <circle cx="60" cy="60" r="16" fill="#dc2626" fillOpacity="0.55" stroke="#fde68a" strokeWidth="1" />
                <circle cx="60" cy="60" r="9" fill="#fbbf24" fillOpacity="0.8" stroke="#fff7ed" strokeWidth="0.9" />
              </g>
              <circle cx="60" cy="60" r="3.5" fill="#fffbeb" className="atmos-anim" style={{ animation: 'atmosPulse 4s ease-in-out infinite' }} />
            </svg>
          </div>
          {sparkles.slice(0, 12).map((p, i) => {
            const colors = [
              'bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,0.95)]',
              'bg-orange-300 shadow-[0_0_6px_rgba(251,146,60,0.9)]',
              'bg-red-300 shadow-[0_0_6px_rgba(248,113,113,0.85)]',
            ];
            return (
              <span
                key={i}
                className={`atmos-anim absolute rounded-full ${colors[i % colors.length]}`}
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
                }}
              />
            );
          })}
        </>
      )}

      {/* Republic Day: Ashoka Chakra + detailed India Gate vector + dynamic L→R/R→L flypasts */}
      {festival === 'republic-day' && (
        <>
          <div
            className="atmos-anim absolute -top-10 -left-8 w-56 h-40 rounded-full bg-orange-500/25 blur-3xl"
            style={{ animation: 'atmosPulse 5.2s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute -bottom-10 right-6 w-56 h-40 rounded-full bg-emerald-500/25 blur-3xl"
            style={{ animation: 'atmosPulse 5.6s ease-in-out -1.5s infinite' }}
          />
          <svg
            className="atmos-anim absolute top-3 left-1/2 -translate-x-1/2 w-24 h-24 opacity-15"
            viewBox="0 0 100 100"
            fill="none"
            stroke="#93c5fd"
            strokeWidth="1.6"
            style={{ animation: 'atmosSpinSlow 45s linear infinite' }}
          >
            <circle cx="50" cy="50" r="42" />
            <circle cx="50" cy="50" r="7" fill="#93c5fd" fillOpacity="0.35" />
            <line x1="50" y1="8" x2="50" y2="92" />
            <line x1="8" y1="50" x2="92" y2="50" />
            <line x1="20" y1="20" x2="80" y2="80" />
            <line x1="80" y1="20" x2="20" y2="80" />
            <line x1="34" y1="11" x2="66" y2="89" />
            <line x1="66" y1="11" x2="34" y2="89" />
            <line x1="11" y1="34" x2="89" y2="66" />
            <line x1="11" y1="66" x2="89" y2="34" />
          </svg>
          <svg
            className="absolute bottom-0 right-3 w-36 h-28 opacity-35 drop-shadow-[0_0_8px_rgba(255,255,255,0.12)]"
            viewBox="0 0 180 130"
          >
            <path d="M58 14 C68 6, 112 6, 122 14 Z" fill="#fef3c7" opacity="0.65" />
            <rect x="44" y="14" width="92" height="5" rx="1" fill="#fde68a" opacity="0.8" />
            <rect x="34" y="19" width="112" height="7" fill="#f8fafc" opacity="0.85" />
            <rect x="26" y="26" width="128" height="4" fill="#cbd5e1" opacity="0.9" />
            <rect x="36" y="30" width="108" height="12" fill="#e2e8f0" opacity="0.85" />
            <line x1="42" y1="36" x2="138" y2="36" stroke="#475569" strokeWidth="1" strokeDasharray="3 2" opacity="0.55" />
            <rect x="30" y="42" width="120" height="4" fill="#f8fafc" opacity="0.9" />
            <rect x="34" y="46" width="112" height="74" fill="#e2e8f0" opacity="0.85" />
            <rect x="44" y="46" width="5" height="74" fill="#cbd5e1" opacity="0.7" />
            <rect x="131" y="46" width="5" height="74" fill="#cbd5e1" opacity="0.7" />
            <path d="M52 108 L52 78 A4 4 0 0 1 60 78 L60 108 Z" fill="#334155" opacity="0.45" />
            <path d="M120 108 L120 78 A4 4 0 0 1 128 78 L128 108 Z" fill="#334155" opacity="0.45" />
            <path d="M68 120 L68 72 A22 22 0 0 1 112 72 L112 120 Z" fill="#1e293b" opacity="0.92" />
            <path d="M72 120 L72 74 A18 18 0 0 1 108 74 L108 120 Z" fill="#0f172a" opacity="0.85" />
            <rect x="20" y="118" width="140" height="5" fill="#f8fafc" opacity="0.85" />
            <rect x="10" y="123" width="160" height="7" fill="#cbd5e1" opacity="0.75" />
          </svg>
        </>
      )}

      {/* Independence Day: tricolor ribbon + ambient glow + subtle tricolor sparkles */}
      {festival === 'independence-day' && (
        <>
          <div className="absolute inset-x-0 top-0 h-1.5 flex opacity-90">
            <div className="flex-1 bg-orange-400" />
            <div className="flex-1 bg-white" />
            <div className="flex-1 bg-emerald-500" />
          </div>
          <div
            className="atmos-anim absolute inset-x-0 top-0 h-16 flex opacity-35 blur-xl"
            style={{ animation: 'atmosPulse 5s ease-in-out infinite' }}
          >
            <div className="flex-1 bg-orange-400" />
            <div className="flex-1 bg-white" />
            <div className="flex-1 bg-emerald-500" />
          </div>
          {sparkles.slice(0, 10).map((p, i) => {
            const colors = ['bg-orange-300/90', 'bg-white/90', 'bg-emerald-300/90'];
            return (
              <span
                key={i}
                className={`atmos-anim absolute rounded-full ${colors[i % colors.length]}`}
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
                }}
              />
            );
          })}
        </>
      )}

      {/* Christmas: fairy-light garland + decorated pine tree + warm crimson/gold glow */}
      {festival === 'christmas' && (
        <>
          <div
            className="atmos-anim absolute -top-12 -left-10 w-52 h-52 rounded-full bg-red-600/25 blur-3xl"
            style={{ animation: 'atmosPulse 5.2s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute -bottom-12 -right-8 w-52 h-52 rounded-full bg-amber-300/30 blur-3xl"
            style={{ animation: 'atmosPulse 5.6s ease-in-out -1.5s infinite' }}
          />
          <div className="absolute inset-x-0 top-0 h-5 flex items-center justify-around px-3 opacity-85">
            {[
              { c: 'bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.95)]', d: '2.2s', dl: '0s' },
              { c: 'bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.95)]', d: '2.6s', dl: '0.4s' },
              { c: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)]', d: '2.1s', dl: '0.8s' },
              { c: 'bg-amber-200 shadow-[0_0_6px_rgba(253,230,138,0.95)]', d: '2.8s', dl: '0.2s' },
              { c: 'bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.95)]', d: '2.3s', dl: '1.1s' },
              { c: 'bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.95)]', d: '2.5s', dl: '0.6s' },
              { c: 'bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.95)]', d: '2.4s', dl: '1.4s' },
              { c: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)]', d: '2.7s', dl: '0.3s' },
            ].map((l, idx) => (
              <span
                key={idx}
                className={`atmos-anim w-1.5 h-1.5 rounded-full ${l.c}`}
                style={{ animation: `atmosTwinkle ${l.d} ease-in-out ${l.dl} infinite` }}
              />
            ))}
          </div>
          <svg
            className="absolute bottom-0 right-4 w-28 h-32 opacity-80 drop-shadow-[0_0_12px_rgba(251,191,36,0.2)]"
            viewBox="0 0 100 120"
          >
            <polygon
              points="50,6 53,15 62,15 55,20 57,29 50,23 43,29 45,20 38,15 47,15"
              fill="#fde047"
              className="atmos-anim"
              style={{ animation: 'atmosPulse 4s ease-in-out infinite' }}
            />
            <polygon points="50,18 28,46 72,46" fill="#065f46" opacity="0.9" />
            <polygon points="50,36 22,68 78,68" fill="#047857" opacity="0.9" />
            <polygon points="50,56 14,94 86,94" fill="#065f46" opacity="0.92" />
            <polygon points="50,74 10,112 90,112" fill="#064e3b" opacity="0.95" />
            <rect x="44" y="110" width="12" height="10" fill="#78350f" opacity="0.9" />
            {[
              [44, 40, '#fde047', 2.2, '2s', '0.1s'],
              [57, 43, '#f87171', 2, '2.4s', '0.6s'],
              [38, 60, '#7dd3fc', 2.2, '2.2s', '0.9s'],
              [52, 56, '#fde047', 2.3, '1.9s', '0.3s'],
              [64, 63, '#f87171', 2.1, '2.6s', '1.2s'],
              [30, 84, '#fbbf24', 2.4, '2.3s', '0.4s'],
              [48, 79, '#f87171', 2.2, '2.1s', '1s'],
              [68, 86, '#6ee7b7', 2.3, '2.5s', '0.7s'],
              [24, 103, '#7dd3fc', 2.4, '2.7s', '0.2s'],
              [44, 100, '#fde047', 2.5, '2s', '0.8s'],
              [62, 104, '#f87171', 2.4, '2.4s', '1.3s'],
              [77, 101, '#fbbf24', 2.2, '2.2s', '0.5s'],
            ].map(([cx, cy, fill, r, dur, delay], idx) => (
              <circle
                key={idx}
                cx={cx as number}
                cy={cy as number}
                r={r as number}
                fill={fill as string}
                className="atmos-anim"
                style={{ animation: `atmosTwinkle ${dur} ease-in-out ${delay} infinite` }}
              />
            ))}
          </svg>
        </>
      )}

      {/* Dynamic particle/effect container for Diwali sky shots, Holi blooms & Republic Day flypasts */}
      <div ref={dynamicRef} className="absolute inset-0 pointer-events-none" />
    </div>
  );
};
