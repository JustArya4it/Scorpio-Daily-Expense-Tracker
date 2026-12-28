import React, { useMemo } from 'react';
import type { DeviceParallax } from '../../../hooks/useDeviceParallax';
import type { WeatherKind } from '../../../utils/weatherAtmosphere';

interface WeatherLayerProps {
  weather: WeatherKind | null;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  parallax: DeviceParallax;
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
  parallax,
}) => {
  // Signed horizontal wind: positive = left-to-right, negative = right-to-left
  const windMag = windSpeedKmh !== null ? Math.min(35, Math.max(4, windSpeedKmh)) : 12;
  const dirRad = ((windDirectionDeg ?? 270) * Math.PI) / 180;
  // Wind coming FROM 270° (West) blows East (left-to-right -> positive)
  const windSign = Math.sin(dirRad) <= 0 ? 1 : -1;
  const signedWind = windSign * windMag + parallax.x * 10;

  const isHeavyRain = weather === 'thunder-rain';
  const showRain = weather === 'rain' || weather === 'thunder-rain';
  const showThunder = weather === 'thunder' || weather === 'thunder-rain';
  const showClouds =
    weather === 'cloudy' || weather === 'fog' || showRain || showThunder || weather === 'snow';
  const darkClouds = showRain || showThunder;

  const rainTiltDeg = Math.max(-28, Math.min(28, -signedWind * 0.85));
  const rainDxPx = Math.round(signedWind * 3.0);

  const raindrops = useMemo<DropSpec[]>(() => {
    const layers = [
      { count: isHeavyRain ? 14 : 9, w: 1, h: 14, durMin: 0.95, durVar: 0.3, alpha: 0.35 },
      { count: isHeavyRain ? 12 : 8, w: 1.5, h: 20, durMin: 0.68, durVar: 0.25, alpha: 0.65 },
      { count: isHeavyRain ? 8 : 5, w: 2, h: 26, durMin: 0.48, durVar: 0.16, alpha: 0.88 },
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
  }, [isHeavyRain]);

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

  if (!weather || weather === 'sunny' || weather === 'clear-night') {
    return null;
  }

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
    </div>
  );
};
