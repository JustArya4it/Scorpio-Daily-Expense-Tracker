import React, { useMemo } from 'react';
import {
  getArcPosition,
  getDayProgress,
  getMoonPhase,
  getNightProgress,
  getSolarSchedule,
  type TimeOfDay,
} from '../../../utils/weatherAtmosphere';

const SKY_GRADIENTS: Record<TimeOfDay, string> = {
  morning:
    'from-amber-400/40 via-orange-300/20 to-sky-300/15 dark:from-amber-600/30 dark:via-orange-500/15 dark:to-sky-800/15',
  afternoon:
    'from-sky-400/25 via-sky-200/10 to-amber-200/20 dark:from-sky-600/25 dark:via-transparent dark:to-amber-600/15',
  evening:
    'from-orange-500/40 via-rose-400/20 to-indigo-700/35 dark:from-orange-700/35 dark:via-rose-700/20 dark:to-indigo-900/45',
  night:
    'from-slate-950/75 via-indigo-950/60 to-indigo-900/45 dark:from-slate-950/85 dark:via-indigo-950/75 dark:to-indigo-950/60',
};

interface StarParticle {
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
}

interface DayTimeLayerProps {
  date: Date;
  timeOfDay: TimeOfDay;
  dimCelestial?: boolean;
}

export const DayTimeLayer: React.FC<DayTimeLayerProps> = ({
  date,
  timeOfDay,
  dimCelestial = false,
}) => {
  const stars = useMemo<StarParticle[]>(
    () =>
      Array.from({ length: 14 }, () => ({
        left: Math.round(6 + Math.random() * 88),
        top: Math.round(4 + Math.random() * 44),
        size: 1.2 + Math.random() * 1.6,
        delay: +(Math.random() * 4).toFixed(2),
        duration: +(2.6 + Math.random() * 3.4).toFixed(2),
      })),
    []
  );

  const solar = getSolarSchedule(date);
  const dayProgress = getDayProgress(date);
  const nightProgress = getNightProgress(date);
  const moonPhase = getMoonPhase(date);

  const isDay = dayProgress !== null;
  const sunArcHeight = 28 + solar.arcHeight * 44;
  const moonArcHeight = 28 + (1.05 - solar.arcHeight) * 40;
  const sunPos = isDay ? getArcPosition(dayProgress, sunArcHeight) : null;
  const moonPos = !isDay && nightProgress !== null ? getArcPosition(nightProgress, moonArcHeight) : null;

  const bright = solar.sunBrightness;
  const outerSize = Math.round(100 + bright * 88);
  const innerSize = Math.round(44 + bright * 36);
  const coreScale = +(0.78 + bright * 0.4).toFixed(2);

  const shadowCfg =
    moonPhase === 'full'
      ? { opacity: 0, cx: 30, cy: 15, r: 13.5, glow: 0.55 }
      : moonPhase === 'half'
      ? { opacity: 1, cx: 31, cy: 18, r: 14, glow: 0.35 }
      : { opacity: 1, cx: 24, cy: 15, r: 13.5, glow: 0.25 };

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden z-0 bg-gradient-to-br transition-colors duration-700 ${SKY_GRADIENTS[timeOfDay]}`}
    >
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: dimCelestial ? 0.32 : 1 }}
      >
        {/* Sun on seasonal arc */}
        {isDay && sunPos && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${sunPos.leftPct}%`,
              top: `${sunPos.topPct}%`,
              transition: 'left 1s linear, top 1s linear',
            }}
          >
            <div
              className="atmos-anim absolute rounded-full blur-2xl"
              style={{
                width: `${outerSize}px`,
                height: `${outerSize}px`,
                background:
                  timeOfDay === 'evening'
                    ? 'rgba(251,146,60,0.5)'
                    : 'rgba(254,240,138,0.42)',
                transform: 'translate(-50%, -50%)',
                animation: 'atmosCelestialPulse 5s ease-in-out infinite',
              }}
            />
            <div
              className="atmos-anim absolute rounded-full blur-xl"
              style={{
                width: `${innerSize}px`,
                height: `${innerSize}px`,
                background:
                  timeOfDay === 'evening'
                    ? 'rgba(253,186,116,0.65)'
                    : 'rgba(254,249,195,0.68)',
                transform: 'translate(-50%, -50%)',
                animation: 'atmosCelestialPulse 4.2s ease-in-out 0.6s infinite',
              }}
            />
            <div
              className="absolute w-7 h-7 rounded-full"
              style={{
                background: timeOfDay === 'evening' ? '#ffedd5' : '#fefce8',
                transform: `translate(-50%, -50%) scale(${coreScale})`,
                boxShadow: `0 0 ${Math.round(14 + bright * 22)}px rgba(253,224,71,${(
                  0.45 +
                  bright * 0.48
                ).toFixed(2)})`,
              }}
            />
          </div>
        )}

        {/* Night stars, occasional shooting stars & cratered moon on seasonal arc */}
        {!isDay && (
          <>
            {stars.map((p, i) => (
              <span
                key={i}
                className="atmos-anim absolute rounded-full bg-indigo-100 shadow-[0_0_6px_rgba(224,231,255,0.9)]"
                style={{
                  left: `${p.left}%`,
                  top: `${p.top}%`,
                  width: `${p.size}px`,
                  height: `${p.size}px`,
                  animation: `atmosTwinkle ${p.duration}s ease-in-out ${p.delay}s infinite`,
                }}
              />
            ))}

            {/* Occasional shooting stars */}
            <span
              className="atmos-anim absolute top-[14%] left-[12%] w-14 h-[2px] rounded-full bg-gradient-to-r from-transparent via-indigo-100/80 to-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
              style={{ animation: 'atmosShootingStar 7s ease-in 1.4s infinite' }}
            />
            <span
              className="atmos-anim absolute top-[26%] left-[40%] w-12 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-indigo-100/70 to-white shadow-[0_0_6px_rgba(255,255,255,0.85)]"
              style={{ animation: 'atmosShootingStar 10s ease-in 5.2s infinite' }}
            />

            {moonPos && (
              <div
                className="absolute pointer-events-none"
                style={{
                  left: `${moonPos.leftPct}%`,
                  top: `${moonPos.topPct}%`,
                  transition: 'left 1s linear, top 1s linear',
                }}
              >
                <div
                  className="atmos-anim absolute w-32 h-32 rounded-full bg-indigo-200 blur-2xl"
                  style={{
                    opacity: shadowCfg.glow,
                    transform: 'translate(-50%, -50%)',
                    animation: 'atmosCelestialPulse 5.8s ease-in-out infinite',
                  }}
                />
                <svg
                  className="absolute w-10 h-10 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0_12px_rgba(224,231,255,0.9)]"
                  viewBox="0 0 36 36"
                >
                  <defs>
                    <clipPath id="scorpioMoonDisk">
                      <circle cx="18" cy="18" r="14" />
                    </clipPath>
                    <mask id="scorpioMoonPhase">
                      <rect x="0" y="0" width="36" height="36" fill="black" />
                      <circle cx="18" cy="18" r="14" fill="white" />
                      <circle
                        cx={shadowCfg.cx}
                        cy={shadowCfg.cy}
                        r={shadowCfg.r}
                        fill="black"
                        opacity={shadowCfg.opacity}
                      />
                    </mask>
                  </defs>
                  <g clipPath="url(#scorpioMoonDisk)" mask="url(#scorpioMoonPhase)">
                    <circle cx="18" cy="18" r="14" fill="#f8fafc" />
                    <circle cx="13" cy="13" r="3.2" fill="#cbd5e1" opacity="0.55" />
                    <circle cx="22" cy="12" r="2.1" fill="#cbd5e1" opacity="0.45" />
                    <circle cx="19" cy="21" r="3.8" fill="#94a3b8" opacity="0.35" />
                    <circle cx="12" cy="23" r="1.8" fill="#cbd5e1" opacity="0.5" />
                    <circle cx="24" cy="20" r="1.4" fill="#94a3b8" opacity="0.4" />
                    <circle cx="16.5" cy="16.5" r="1.1" fill="#94a3b8" opacity="0.35" />
                  </g>
                </svg>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
