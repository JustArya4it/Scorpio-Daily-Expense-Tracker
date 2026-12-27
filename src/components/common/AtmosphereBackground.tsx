import React, { useEffect, useState } from 'react';
import { Sun, Moon, Cloud, CloudRain, CloudLightning, CloudFog, Snowflake, Sparkles } from 'lucide-react';
import { fetchAtmosphere, getTimeOfDay, isAtmosphereEnabled, type AtmosphereState } from '../../utils/weatherAtmosphere';

const TIME_GRADIENTS: Record<string, string> = {
  morning: 'from-amber-200/20 via-orange-100/10 to-transparent dark:from-amber-500/10 dark:via-orange-400/5',
  afternoon: 'from-sky-200/15 via-transparent to-amber-100/10 dark:from-sky-500/10 dark:via-transparent',
  evening: 'from-orange-300/20 via-rose-200/10 to-indigo-200/15 dark:from-orange-500/15 dark:via-rose-500/10 dark:to-indigo-500/10',
  night: 'from-indigo-900/15 via-slate-800/10 to-transparent dark:from-indigo-500/15 dark:via-slate-700/10',
};

export const AtmosphereBackground: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => isAtmosphereEnabled());
  const [state, setState] = useState<AtmosphereState>({
    weather: null,
    temperatureC: null,
    festival: null,
    timeOfDay: getTimeOfDay(),
  });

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

  const { weather, temperatureC, festival, timeOfDay } = state;

  const badgeIcon = (() => {
    if (festival) return <Sparkles className="w-3 h-3 text-amber-200" />;
    switch (weather) {
      case 'rain':
        return <CloudRain className="w-3 h-3 text-sky-200" />;
      case 'thunder':
        return <CloudLightning className="w-3 h-3 text-amber-200" />;
      case 'snow':
        return <Snowflake className="w-3 h-3 text-sky-100" />;
      case 'cloudy':
        return <Cloud className="w-3 h-3 text-slate-200" />;
      case 'fog':
        return <CloudFog className="w-3 h-3 text-slate-200" />;
      case 'clear-night':
        return <Moon className="w-3 h-3 text-indigo-200" />;
      default:
        return timeOfDay === 'night'
          ? <Moon className="w-3 h-3 text-indigo-200" />
          : <Sun className="w-3 h-3 text-amber-200" />;
    }
  })();

  const timeLabel = timeOfDay.charAt(0).toUpperCase() + timeOfDay.slice(1);
  const festivalLabel = festival
    ? festival.replace('-', ' ').replace(/\b\w/g, c => c.toUpperCase())
    : null;
  const badgeText = festivalLabel
    ? festivalLabel
    : temperatureC !== null
    ? `${timeLabel} • ${Math.round(temperatureC)}°C`
    : timeLabel;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none z-0 bg-gradient-to-br ${TIME_GRADIENTS[timeOfDay] || ''} opacity-95`}
    >
      {/* Compact status pill */}
      <div className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[10px] font-semibold text-white/95 shadow-sm">
        {badgeIcon}
        <span>{badgeText}</span>
      </div>
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          .atmos-anim { animation: none !important; }
        }
        @keyframes atmosFloat {
          0%, 100% { transform: translateY(0px) scale(1); opacity: 0.45; }
          50% { transform: translateY(-8px) scale(1.08); opacity: 0.85; }
        }
        @keyframes atmosFall {
          0% { transform: translateY(-16px); opacity: 0; }
          15% { opacity: 0.65; }
          100% { transform: translateY(180px); opacity: 0; }
        }
        @keyframes atmosDrift {
          0% { transform: translateX(-10%); }
          100% { transform: translateX(110%); }
        }
        @keyframes atmosPulse {
          0%, 100% { opacity: 0.18; transform: scale(1); }
          50% { opacity: 0.32; transform: scale(1.08); }
        }
      `}</style>

      {/* Festival overlay takes subtle priority */}
      {festival === 'diwali' && (
        <>
          <div
            className="atmos-anim absolute -top-8 -right-8 w-44 h-44 rounded-full bg-amber-400/25 blur-3xl"
            style={{ animation: 'atmosPulse 5s ease-in-out infinite' }}
          />
          {[12, 28, 46, 66, 82].map((left, i) => (
            <span
              key={left}
              className="atmos-anim absolute w-1.5 h-1.5 rounded-full bg-amber-300/80 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
              style={{
                left: `${left}%`,
                top: `${18 + (i % 3) * 24}%`,
                animation: `atmosFloat ${3.5 + i * 0.6}s ease-in-out infinite`,
              }}
            />
          ))}
        </>
      )}

      {(festival === 'holi' || festival === 'new-year') && (
        <>
          {[
            { left: '14%', top: '20%', color: 'bg-pink-400/40' },
            { left: '34%', top: '65%', color: 'bg-amber-400/40' },
            { left: '58%', top: '25%', color: 'bg-emerald-400/40' },
            { left: '78%', top: '58%', color: 'bg-sky-400/40' },
            { left: '88%', top: '18%', color: 'bg-violet-400/40' },
          ].map((dot, i) => (
            <span
              key={i}
              className={`atmos-anim absolute w-2 h-2 rounded-full ${dot.color}`}
              style={{
                left: dot.left,
                top: dot.top,
                animation: `atmosFloat ${4 + i * 0.5}s ease-in-out infinite`,
              }}
            />
          ))}
        </>
      )}

      {festival === 'christmas' && (
        <>
          {[10, 24, 42, 58, 74, 88].map((left, i) => (
            <span
              key={left}
              className="atmos-anim absolute w-1.5 h-1.5 rounded-full bg-white/70"
              style={{
                left: `${left}%`,
                top: '-10px',
                animation: `atmosFall ${6 + (i % 3) * 2}s linear ${i * 0.8}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {(festival === 'independence-day' || festival === 'republic-day') && (
        <div className="absolute inset-x-0 top-0 h-1.5 flex opacity-60">
          <div className="flex-1 bg-orange-400/60" />
          <div className="flex-1 bg-white/70" />
          <div className="flex-1 bg-emerald-500/60" />
        </div>
      )}

      {/* Subtle weather atmosphere when no festival overrides */}
      {!festival && weather === 'sunny' && (
        <div
          className="atmos-anim absolute -top-12 -right-12 w-48 h-48 rounded-full bg-amber-300/25 dark:bg-amber-400/15 blur-3xl"
          style={{ animation: 'atmosPulse 6s ease-in-out infinite' }}
        />
      )}

      {!festival && weather === 'clear-night' && (
        <>
          {[18, 38, 62, 80, 90].map((left, i) => (
            <span
              key={left}
              className="atmos-anim absolute w-1 h-1 rounded-full bg-indigo-200/70"
              style={{
                left: `${left}%`,
                top: `${16 + (i % 3) * 22}%`,
                animation: `atmosFloat ${4 + i * 0.7}s ease-in-out infinite`,
              }}
            />
          ))}
        </>
      )}

      {!festival && (weather === 'rain' || weather === 'thunder') && (
        <>
          {[12, 26, 40, 54, 68, 82, 92].map((left, i) => (
            <span
              key={left}
              className="atmos-anim absolute w-px h-5 bg-sky-300/50 dark:bg-sky-400/40 rotate-12"
              style={{
                left: `${left}%`,
                top: '-16px',
                animation: `atmosFall ${1.8 + (i % 3) * 0.4}s linear ${i * 0.25}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {!festival && weather === 'snow' && (
        <>
          {[14, 30, 48, 66, 84].map((left, i) => (
            <span
              key={left}
              className="atmos-anim absolute w-1.5 h-1.5 rounded-full bg-white/70"
              style={{
                left: `${left}%`,
                top: '-12px',
                animation: `atmosFall ${5.5 + (i % 3) * 1.5}s linear ${i * 0.9}s infinite`,
              }}
            />
          ))}
        </>
      )}

      {!festival && (weather === 'cloudy' || weather === 'fog') && (
        <div
          className="atmos-anim absolute top-2 w-56 h-16 rounded-full bg-slate-300/20 dark:bg-slate-400/10 blur-2xl"
          style={{ animation: 'atmosDrift 24s linear infinite' }}
        />
      )}
    </div>
  );
};
