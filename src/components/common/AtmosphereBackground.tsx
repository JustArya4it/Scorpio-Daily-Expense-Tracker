import React, { useEffect, useState } from 'react';
import { useDeviceParallax } from '../../hooks/useDeviceParallax';
import {
  detectFestival,
  detectSeason,
  fetchAtmosphere,
  getTimeOfDay,
  isAtmosphereEnabled,
  type AtmosphereState,
} from '../../utils/weatherAtmosphere';
import { DayTimeLayer } from './atmosphere/DayTimeLayer';
import { FestivityLayer } from './atmosphere/FestivityLayer';
import { WeatherLayer } from './atmosphere/WeatherLayer';

export const AtmosphereBackground: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => isAtmosphereEnabled());
  const [refreshTick, setRefreshTick] = useState(0);
  const [now, setNow] = useState<Date>(() => new Date());
  const [state, setState] = useState<AtmosphereState>(() => ({
    weather: null,
    temperatureC: null,
    windSpeedKmh: null,
    windDirectionDeg: null,
    precipitationMm: null,
    festival: detectFestival(),
    timeOfDay: getTimeOfDay(),
  }));

  const parallax = useDeviceParallax(enabled);

  // Listen to Settings toggle / city changes and re-fetch immediately
  useEffect(() => {
    const onToggle = () => {
      setEnabled(isAtmosphereEnabled());
      setRefreshTick(t => t + 1);
    };
    window.addEventListener('scorpio:atmosphere-toggle', onToggle);
    return () => window.removeEventListener('scorpio:atmosphere-toggle', onToggle);
  }, []);

  // Refresh clock every minute so sun/moon arc & time-of-day stay live
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      const current = new Date();
      setNow(current);
      setState(prev => ({
        ...prev,
        timeOfDay: getTimeOfDay(current),
        festival: detectFestival(current),
      }));
    }, 60 * 1000);
    return () => window.clearInterval(id);
  }, [enabled]);

  // Fetch live weather (30-min cache inside fetchAtmosphere)
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetchAtmosphere().then(res => {
      if (active) setState(res);
    });
    return () => {
      active = false;
    };
  }, [enabled, refreshTick]);

  if (!enabled) return null;

  const { weather, temperatureC, windSpeedKmh, windDirectionDeg, festival, timeOfDay } = state;
  const dimCelestial =
    weather !== null && weather !== 'sunny' && weather !== 'clear-night';

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0">
      <style>{`
        .atmos-anim { will-change: transform, opacity; }
        @media (prefers-reduced-motion: reduce) {
          .atmos-anim { animation: none !important; will-change: auto; }
        }
        @keyframes atmosTwinkle {
          0%, 100% { transform: scale(0.85); opacity: 0.2; }
          50% { transform: scale(1.15); opacity: 0.65; }
        }
        @keyframes atmosPulse {
          0%, 100% { opacity: 0.25; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(1.08); }
        }
        @keyframes atmosCelestialPulse {
          0%, 100% { opacity: 0.35; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.58; transform: translate(-50%, -50%) scale(1.08); }
        }
        @keyframes atmosShootingStar {
          0%, 74%, 100% { transform: translate(0, 0) rotate(24deg) scaleX(0.2); opacity: 0; }
          76% { opacity: 1; transform: translate(0, 0) rotate(24deg) scaleX(1); }
          83% { transform: translate(240px, 105px) rotate(24deg) scaleX(0.9); opacity: 0; }
        }
        @keyframes atmosCloudDriftR {
          0% { transform: translateX(-40%); }
          100% { transform: translateX(140%); }
        }
        @keyframes atmosCloudDriftL {
          0% { transform: translateX(140%); }
          100% { transform: translateX(-40%); }
        }
        @keyframes atmosRainFall {
          0% { transform: translate(0, -28px) rotate(var(--tilt, 12deg)); opacity: 0; }
          12% { opacity: var(--alpha, 0.75); }
          100% { transform: translate(var(--dx, 36px), 235px) rotate(var(--tilt, 12deg)); opacity: 0; }
        }
        @keyframes atmosSnowFall {
          0% { transform: translate(0, -16px); opacity: 0; }
          15% { opacity: 0.9; }
          50% { transform: translate(var(--sway, 14px), 110px); }
          100% { transform: translate(calc(var(--sway, 14px) * -0.6), 235px); opacity: 0; }
        }
        @keyframes atmosPetalDrift {
          0%   { transform: translate(0px, -16px) rotate(0deg) scaleX(1); opacity: 0; }
          10%  { opacity: 0.85; }
          25%  { transform: translate(calc(var(--dx, 100px) * 0.22), 42px) rotate(35deg) scaleX(0.45); }
          50%  { transform: translate(calc(var(--dx, 100px) * 0.48), 98px) rotate(-20deg) scaleX(1); }
          75%  { transform: translate(calc(var(--dx, 100px) * 0.74), 152px) rotate(28deg) scaleX(0.5); }
          90%  { opacity: 0.78; }
          100% { transform: translate(var(--dx, 100px), 210px) rotate(-15deg) scaleX(0.9); opacity: 0; }
        }
        @keyframes atmosBreezeStreak {
          0% { transform: translateX(-120%); opacity: 0; }
          25% { opacity: 0.45; }
          75% { opacity: 0.35; }
          100% { transform: translateX(260%); opacity: 0; }
        }
        @keyframes atmosFlash {
          0%, 82%, 100% { opacity: 0; }
          84% { opacity: 0.34; }
          86% { opacity: 0.04; }
          88% { opacity: 0.24; }
          91% { opacity: 0; }
        }
        @keyframes atmosBolt {
          0%, 83%, 100% { opacity: 0; }
          84.5% { opacity: 1; }
          86% { opacity: 0.15; }
          87.5% { opacity: 0.95; }
          90% { opacity: 0; }
        }
        @keyframes atmosFloatUp {
          0% { transform: translateY(18px) scale(0.9); opacity: 0; }
          20% { opacity: 0.85; }
          100% { transform: translateY(-190px) scale(1.1); opacity: 0; }
        }
        @keyframes atmosSkyShotBurst {
          0% { transform: translate(-50%, -50%) scale(0.15); opacity: 0; }
          12% { opacity: 1; }
          100% { transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty))) scale(0.6); opacity: 0; }
        }
        @keyframes atmosRocketTrail {
          0% { transform: translateY(90px) scaleY(1); opacity: 0; }
          35% { opacity: 0.9; }
          100% { transform: translateY(0) scaleY(0.2); opacity: 0; }
        }
        @keyframes atmosGulalBloom {
          0% { transform: translate(-50%, -50%) scale(0.25); opacity: 0; }
          22% { opacity: 0.55; }
          100% { transform: translate(-50%, -50%) scale(2.1); opacity: 0; }
        }
        @keyframes atmosGulalDust {
          0% { transform: translate(-50%, -50%) scale(0.5); opacity: 0; }
          28% { opacity: 0.4; }
          100% { transform: translate(calc(-50% + var(--tx)), calc(-50% + var(--ty))) scale(1.6); opacity: 0; }
        }
        @keyframes atmosSpinSlow {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes atmosFlyLR {
          0% { transform: translate(-115%, 18px); opacity: 0; }
          10% { opacity: 0.95; }
          85% { opacity: 0.9; }
          100% { transform: translate(125%, -22px); opacity: 0; }
        }
        @keyframes atmosFlyRL {
          0% { transform: translate(125%, 18px) scaleX(-1); opacity: 0; }
          10% { opacity: 0.95; }
          85% { opacity: 0.9; }
          100% { transform: translate(-115%, -22px) scaleX(-1); opacity: 0; }
        }
      `}</style>

      {/* Layer 1: Day Time (seasonal arc sun & cratered moon, stars, shooting stars) */}
      <DayTimeLayer date={now} timeOfDay={timeOfDay} dimCelestial={dimCelestial} />

      {/* Layer 2: Weather + 6 Indian Seasons (Ritus) */}
      <WeatherLayer
        weather={weather}
        temperatureC={temperatureC}
        windSpeedKmh={windSpeedKmh}
        windDirectionDeg={windDirectionDeg}
        precipitationMm={state.precipitationMm}
        parallax={parallax}
        season={detectSeason(now)}
        timeOfDay={timeOfDay}
      />

      {/* Layer 3: Festivities (additive celebration overlays) */}
      <FestivityLayer festival={festival} date={now} />
    </div>
  );
};
