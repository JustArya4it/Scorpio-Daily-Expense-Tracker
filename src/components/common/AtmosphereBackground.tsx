import React, { useEffect, useMemo, useState } from 'react';
import { fetchAtmosphere, getTimeOfDay, isAtmosphereEnabled, type AtmosphereState } from '../../utils/weatherAtmosphere';

const TIME_GRADIENTS: Record<string, string> = {
  morning:
    'from-amber-300/30 via-orange-200/15 to-transparent dark:from-amber-500/20 dark:via-orange-400/10',
  afternoon:
    'from-sky-300/20 via-transparent to-amber-200/15 dark:from-sky-500/15 dark:via-transparent',
  evening:
    'from-orange-400/30 via-rose-300/15 to-indigo-400/25 dark:from-orange-600/25 dark:via-rose-600/15 dark:to-indigo-600/20',
  night:
    'from-indigo-950/65 via-slate-900/50 to-transparent dark:from-indigo-950/75 dark:via-slate-950/55',
};

interface Particle {
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
}

function makeParticles(count: number, maxTop = 85): Particle[] {
  return Array.from({ length: count }, () => ({
    left: Math.round(4 + Math.random() * 92),
    top: Math.round(6 + Math.random() * maxTop),
    size: 1 + Math.round(Math.random() * 2),
    delay: +(Math.random() * 4).toFixed(2),
    duration: +(2.6 + Math.random() * 3.4).toFixed(2),
  }));
}

export const AtmosphereBackground: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => isAtmosphereEnabled());
  const [state, setState] = useState<AtmosphereState>({
    weather: null,
    temperatureC: null,
    festival: null,
    timeOfDay: getTimeOfDay(),
  });

  const stars = useMemo(() => makeParticles(14, 82), []);
  const raindrops = useMemo(() => makeParticles(14, 20), []);
  const festivalDots = useMemo(() => makeParticles(10, 80), []);

  useEffect(() => {
    const onToggle = () => setEnabled(isAtmosphereEnabled());
    window.addEventListener('scorpio:atmosphere-toggle', onToggle);
    return () => window.removeEventListener('scorpio:atmosphere-toggle', onToggle);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetchAtmosphere().then(res => {
      if (active) setState(res);
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  if (!enabled) return null;

  const { weather, festival, timeOfDay } = state;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none z-0 bg-gradient-to-br ${TIME_GRADIENTS[timeOfDay] || ''}`}
    >
      <style>{`
        .atmos-anim { will-change: transform; }
        @media (prefers-reduced-motion: reduce) {
          .atmos-anim { animation: none !important; will-change: auto; }
        }
        @keyframes atmosTwinkle {
          0%, 100% { transform: scale(0.9); opacity: 0.35; }
          50% { transform: scale(1.25); opacity: 0.95; }
        }
        @keyframes atmosFall {
          0% { transform: translateY(-20px); opacity: 0; }
          15% { opacity: 0.75; }
          100% { transform: translateY(220px); opacity: 0; }
        }
        @keyframes atmosDrift {
          0% { transform: translateX(-20%); }
          100% { transform: translateX(120%); }
        }
        @keyframes atmosPulse {
          0%, 100% { opacity: 0.22; transform: scale(1); }
          50% { opacity: 0.38; transform: scale(1.08); }
        }
        @keyframes atmosFlash {
          0%, 92%, 100% { opacity: 0; }
          94% { opacity: 0.22; }
          96% { opacity: 0.05; }
          98% { opacity: 0.16; }
        }
      `}</style>

      {/* Festival overlay */}
      {festival === 'diwali' && (
        <>
          <div
            className="atmos-anim absolute -top-8 -right-8 w-48 h-48 rounded-full bg-amber-400/30 blur-3xl"
            style={{ animation: 'atmosPulse 5s ease-in-out infinite' }}
          />
          {festivalDots.map((p, i) => (
            <span
              key={i}
              className="atmos-anim absolute rounded-full bg-amber-300/90 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: `${p.size + 2}px`,
                height: `${p.size + 2}px`,
                animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {(festival === 'holi' || festival === 'new-year') && (
        <>
          {festivalDots.map((p, i) => {
            const colors = ['bg-pink-400/50', 'bg-amber-400/50', 'bg-emerald-400/50', 'bg-sky-400/50', 'bg-violet-400/50'];
            return (
              <span
                key={i}
                className={`atmos-anim absolute rounded-full ${colors[i % colors.length]}`}
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: `${p.size + 4}px`,
                  height: `${p.size + 4}px`,
                  animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
                }}
              />
            );
          })}
        </>
      )}

      {festival === 'christmas' && (
        <>
          {raindrops.map((p, i) => (
            <span
              key={i}
              className="atmos-anim absolute rounded-full bg-white/80"
              style={{
                left: `${p.left}%`,
                top: `-12px`,
                width: `${p.size + 2}px`,
                height: `${p.size + 2}px`,
                animation: `atmosFall ${p.duration + 3}s linear ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {festival === 'navratri' && (
        <>
          <div
            className="atmos-anim absolute -top-10 -right-10 w-52 h-52 rounded-full bg-fuchsia-400/25 blur-3xl"
            style={{ animation: 'atmosPulse 5.5s ease-in-out infinite' }}
          />
          {festivalDots.map((p, i) => {
            const colors = ['bg-fuchsia-300/80', 'bg-amber-300/80', 'bg-rose-300/80', 'bg-orange-300/80'];
            return (
              <span
                key={i}
                className={`atmos-anim absolute rounded-full ${colors[i % colors.length]}`}
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: `${p.size + 2}px`,
                  height: `${p.size + 2}px`,
                  animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
                }}
              />
            );
          })}
        </>
      )}

      {(festival === 'independence-day' || festival === 'republic-day') && (
        <div className="absolute inset-x-0 top-0 h-1.5 flex opacity-70">
          <div className="flex-1 bg-orange-400/70" />
          <div className="flex-1 bg-white/80" />
          <div className="flex-1 bg-emerald-500/70" />
        </div>
      )}

      {/* Weather / Time-of-day atmosphere */}
      {!festival && (weather === 'sunny' || ((timeOfDay === 'morning' || timeOfDay === 'afternoon') && !weather)) && (
        <>
          <div
            className="atmos-anim absolute -top-14 -right-14 w-56 h-56 rounded-full bg-amber-300/30 blur-3xl"
            style={{ animation: 'atmosPulse 6s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute -top-4 -right-4 w-28 h-28 rounded-full bg-yellow-100/25 blur-2xl"
            style={{ animation: 'atmosPulse 4.8s ease-in-out 0.6s infinite' }}
          />
        </>
      )}

      {!festival && (weather === 'clear-night' || timeOfDay === 'night') && (
        <>
          {/* Layered moonlight glow + softly lit crescent moon */}
          <div
            className="atmos-anim absolute -top-10 -right-8 w-44 h-44 rounded-full bg-indigo-200/30 blur-3xl"
            style={{ animation: 'atmosPulse 6s ease-in-out infinite' }}
          />
          <div
            className="atmos-anim absolute top-0 right-1 w-20 h-20 rounded-full bg-white/25 blur-2xl"
            style={{ animation: 'atmosPulse 4.5s ease-in-out 0.8s infinite' }}
          />
          <svg
            className="absolute top-3.5 right-4 w-9 h-9 text-amber-50/90 drop-shadow-[0_0_14px_rgba(224,231,255,0.95)]"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
          {stars.map((p, i) => (
            <span
              key={i}
              className="atmos-anim absolute rounded-full bg-indigo-100/90 shadow-[0_0_6px_rgba(224,231,255,0.9)]"
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                width: `${p.size + 1}px`,
                height: `${p.size + 1}px`,
                animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {!festival && (weather === 'rain' || weather === 'thunder') && (
        <>
          {weather === 'thunder' && (
            <div
              className="atmos-anim absolute inset-0 bg-indigo-100"
              style={{ animation: 'atmosFlash 7s ease-in-out infinite' }}
            />
          )}
          {raindrops.map((p, i) => (
            <span
              key={i}
              className="atmos-anim absolute w-px h-6 bg-sky-300/60 rotate-12"
              style={{
                left: `${p.left}%`,
                top: '-18px',
                animation: `atmosFall ${(p.duration * 0.45).toFixed(2)}s linear ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {!festival && weather === 'snow' && (
        <>
          {raindrops.map((p, i) => (
            <span
              key={i}
              className="atmos-anim absolute rounded-full bg-white/80"
              style={{
                left: `${p.left}%`,
                top: '-12px',
                width: `${p.size + 2}px`,
                height: `${p.size + 2}px`,
                animation: `atmosFall ${p.duration + 2.5}s linear ${p.delay}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {!festival && (weather === 'cloudy' || weather === 'fog') && (
        <>
          <div
            className="atmos-anim absolute top-2 w-60 h-16 rounded-full bg-slate-300/25 blur-2xl"
            style={{ animation: 'atmosDrift 24s linear infinite' }}
          />
          {weather === 'fog' && (
            <div
              className="atmos-anim absolute bottom-0 inset-x-0 h-16 bg-gradient-to-t from-slate-200/25 via-slate-300/10 to-transparent blur-xl"
              style={{ animation: 'atmosPulse 7s ease-in-out infinite' }}
            />
          )}
        </>
      )}
    </div>
  );
};
