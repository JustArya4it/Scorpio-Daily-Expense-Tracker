export type WeatherKind =
  | 'sunny'
  | 'clear-night'
  | 'cloudy'
  | 'rain'
  | 'thunder'
  | 'thunder-rain'
  | 'fog'
  | 'snow';

export type FestivalKind =
  | 'new-year'
  | 'republic-day'
  | 'holi'
  | 'independence-day'
  | 'navratri'
  | 'diwali'
  | 'christmas'
  | null;

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export type MoonPhaseKind = 'new' | 'crescent' | 'half' | 'full';

export interface SolarSchedule {
  sunriseMin: number;
  sunsetMin: number;
  arcHeight: number; // 0..1 relative seasonal arc height
  sunBrightness: number; // 0..1 relative seasonal brightness
}

export interface AtmosphereState {
  weather: WeatherKind | null;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
  festival: FestivalKind;
  timeOfDay: TimeOfDay;
}

// Approximate monthly sunrise/sunset minutes (India / Northern Hemisphere) + arc height & brightness
const SOLAR_BY_MONTH: Record<number, SolarSchedule> = {
  1:  { sunriseMin: 430, sunsetMin: 1065, arcHeight: 0.46, sunBrightness: 0.55 },
  2:  { sunriseMin: 415, sunsetMin: 1090, arcHeight: 0.58, sunBrightness: 0.68 },
  3:  { sunriseMin: 390, sunsetMin: 1110, arcHeight: 0.70, sunBrightness: 0.80 },
  4:  { sunriseMin: 360, sunsetMin: 1125, arcHeight: 0.80, sunBrightness: 0.92 },
  5:  { sunriseMin: 335, sunsetMin: 1145, arcHeight: 0.90, sunBrightness: 1.00 },
  6:  { sunriseMin: 325, sunsetMin: 1155, arcHeight: 0.96, sunBrightness: 1.00 },
  7:  { sunriseMin: 335, sunsetMin: 1150, arcHeight: 0.92, sunBrightness: 0.78 },
  8:  { sunriseMin: 355, sunsetMin: 1130, arcHeight: 0.82, sunBrightness: 0.75 },
  9:  { sunriseMin: 370, sunsetMin: 1095, arcHeight: 0.70, sunBrightness: 0.72 },
  10: { sunriseMin: 385, sunsetMin: 1060, arcHeight: 0.58, sunBrightness: 0.65 },
  11: { sunriseMin: 410, sunsetMin: 1040, arcHeight: 0.48, sunBrightness: 0.56 },
  12: { sunriseMin: 425, sunsetMin: 1045, arcHeight: 0.44, sunBrightness: 0.52 },
};

export function getSolarSchedule(date: Date = new Date()): SolarSchedule {
  return SOLAR_BY_MONTH[date.getMonth() + 1] || SOLAR_BY_MONTH[3];
}

export function getDayProgress(date: Date = new Date()): number | null {
  const s = getSolarSchedule(date);
  const mins = date.getHours() * 60 + date.getMinutes();
  if (mins < s.sunriseMin || mins > s.sunsetMin) return null;
  return (mins - s.sunriseMin) / Math.max(1, s.sunsetMin - s.sunriseMin);
}

export function getNightProgress(date: Date = new Date()): number | null {
  const s = getSolarSchedule(date);
  const mins = date.getHours() * 60 + date.getMinutes();
  if (mins >= s.sunriseMin && mins <= s.sunsetMin) return null;
  const nightLen = 1440 - s.sunsetMin + s.sunriseMin;
  const elapsed = mins > s.sunsetMin ? mins - s.sunsetMin : 1440 - s.sunsetMin + mins;
  return elapsed / Math.max(1, nightLen);
}

export function getArcPosition(progress: number, peakHeightPct: number): { leftPct: number; topPct: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  return {
    leftPct: 10 + clamped * 80,
    // Keep the arc in the upper sky (above the Dashboard action buttons)
    topPct: 54 - Math.sin(clamped * Math.PI) * (peakHeightPct * 0.56),
  };
}

export function getMoonPhase(date: Date = new Date()): MoonPhaseKind {
  // Reference known New Moon: 2000-01-06 18:14 UTC
  const synodicMs = 29.53058867 * 24 * 60 * 60 * 1000;
  const refMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const phase = (((date.getTime() - refMs) % synodicMs) + synodicMs) % synodicMs / synodicMs;
  if (phase < 0.08 || phase > 0.92) return 'crescent'; // keep visible softly
  if (phase < 0.22 || phase > 0.78) return 'crescent';
  if (phase < 0.34 || phase > 0.66) return 'half';
  return 'full';
}

export function getTimeOfDay(date: Date = new Date()): TimeOfDay {
  const p = getDayProgress(date);
  if (p === null) return 'night';
  if (p < 0.28) return 'morning';
  if (p < 0.72) return 'afternoon';
  return 'evening';
}

export type SeasonKind =
  | 'vasanta'  // Spring (Mar-Apr)
  | 'grishma'  // Summer (May-Jun)
  | 'varsha'   // Monsoon (Jul-Aug)
  | 'sharad'   // Autumn (Sep-Oct)
  | 'hemanta'  // Pre-winter (Nov-Dec)
  | 'shishira'; // Winter (Jan-Feb)

export function detectSeason(date: Date = new Date()): SeasonKind {
  const m = date.getMonth() + 1; // 1-12
  if (m === 3 || m === 4) return 'vasanta';
  if (m === 5 || m === 6) return 'grishma';
  if (m === 7 || m === 8) return 'varsha';
  if (m === 9 || m === 10) return 'sharad';
  if (m === 11 || m === 12) return 'hemanta';
  return 'shishira';
}

export function isSpringSeason(date: Date = new Date()): boolean {
  return detectSeason(date) === 'vasanta';
}

const CACHE_KEY = 'scorpio_weather_atmosphere_v2';
const CACHE_TTL_MS = 30 * 60 * 1000;
const ENABLED_KEY = 'scorpio_atmosphere_enabled_v1';
const CITY_KEY = 'scorpio_weather_city_v1';

export function getWeatherCity(): string {
  try {
    return localStorage.getItem(CITY_KEY) || '';
  } catch {
    return '';
  }
}

export function setWeatherCity(city: string): void {
  try {
    const trimmed = city.trim();
    if (trimmed) {
      localStorage.setItem(CITY_KEY, trimmed);
    } else {
      localStorage.removeItem(CITY_KEY);
    }
    localStorage.removeItem(CACHE_KEY);
    window.dispatchEvent(new Event('scorpio:atmosphere-toggle'));
  } catch {
    // ignore
  }
}

export function isAtmosphereEnabled(): boolean {
  try {
    const val = localStorage.getItem(ENABLED_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setAtmosphereEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(ENABLED_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new Event('scorpio:atmosphere-toggle'));
  } catch {
    // ignore
  }
}

interface CachedWeather {
  timestamp: number;
  weather: WeatherKind;
  temperatureC: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  precipitationMm: number | null;
}

function mapWmoCode(code: number, isDay: boolean, precipitationMm: number | null): WeatherKind {
  if (code === 0) return isDay ? 'sunny' : 'clear-night';
  if (code >= 1 && code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) {
    // Support dry thunder vs thunder + rain
    return precipitationMm !== null && precipitationMm > 0 ? 'thunder-rain' : 'thunder';
  }
  return isDay ? 'sunny' : 'clear-night';
}

// Year-keyed accurate windows for major lunar festivals (2025-2028)
const FESTIVAL_WINDOWS: Record<number, { holi: [number, number, number]; navratri: [number, number, number, number]; diwali: [number, number, number, number] }> = {
  2025: { holi: [3, 12, 16], navratri: [9, 22, 10, 2], diwali: [10, 18, 10, 23] },
  2026: { holi: [3, 2, 6],   navratri: [10, 11, 10, 20], diwali: [11, 6, 11, 11] },
  2027: { holi: [3, 20, 24], navratri: [9, 30, 10, 9], diwali: [10, 27, 11, 1] },
  2028: { holi: [3, 9, 13],  navratri: [9, 19, 9, 28], diwali: [10, 15, 10, 20] },
};

function inDateRange(m: number, d: number, sm: number, sd: number, em: number, ed: number): boolean {
  const val = m * 100 + d;
  return val >= sm * 100 + sd && val <= em * 100 + ed;
}

export function detectFestival(date: Date = new Date()): FestivalKind {
  const y = date.getFullYear();
  const m = date.getMonth() + 1; // 1-12
  const d = date.getDate();

  if ((m === 12 && d === 31) || (m === 1 && d <= 2)) return 'new-year';
  if (m === 1 && d >= 25 && d <= 27) return 'republic-day';
  if (m === 8 && d >= 14 && d <= 16) return 'independence-day';
  if (m === 12 && d >= 22 && d <= 26) return 'christmas';

  const win = FESTIVAL_WINDOWS[y];
  if (win) {
    if (m === win.holi[0] && d >= win.holi[1] && d <= win.holi[2]) return 'holi';
    if (inDateRange(m, d, win.navratri[0], win.navratri[1], win.navratri[2], win.navratri[3])) return 'navratri';
    if (inDateRange(m, d, win.diwali[0], win.diwali[1], win.diwali[2], win.diwali[3])) return 'diwali';
    return null;
  }

  // Fallback approximate windows for other years
  if (m === 3 && d >= 10 && d <= 24) return 'holi';
  if (m === 10 && d >= 1 && d <= 12) return 'navratri';
  if ((m === 10 && d >= 20) || (m === 11 && d <= 10)) return 'diwali';

  return null;
}

function readCachedWeather(): CachedWeather | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWeather;
    if (!parsed || Date.now() - parsed.timestamp > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchAtmosphere(): Promise<AtmosphereState> {
  const festival = detectFestival();
  const timeOfDay = getTimeOfDay();
  const cached = readCachedWeather();
  if (cached) {
    return {
      weather: cached.weather,
      temperatureC: cached.temperatureC,
      windSpeedKmh: cached.windSpeedKmh,
      windDirectionDeg: cached.windDirectionDeg,
      precipitationMm: cached.precipitationMm,
      festival,
      timeOfDay,
    };
  }

  try {
    const savedCity = getWeatherCity();
    let coords: { lat: number; lon: number };

    if (savedCity) {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(savedCity)}&count=1`
      );
      if (!geoRes.ok) throw new Error('City lookup failed');
      const geoData = await geoRes.json();
      const first = geoData?.results?.[0];
      if (!first) throw new Error('City not found');
      coords = { lat: Number(first.latitude), lon: Number(first.longitude) };
    } else {
      coords = await new Promise<{ lat: number; lon: number }>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation unavailable'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
          err => reject(err),
          { timeout: 6000, maximumAge: 600000 }
        );
      });
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(
      3
    )}&longitude=${coords.lon.toFixed(
      3
    )}&current=temperature_2m,weather_code,is_day,precipitation,wind_speed_10m,wind_direction_10m`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather fetch failed');
    const data = await res.json();
    const cur = data?.current ?? {};
    const code = Number(cur.weather_code ?? 0);
    const isDay = Boolean(cur.is_day ?? 1);
    const temp = typeof cur.temperature_2m === 'number' ? cur.temperature_2m : null;
    const windSpeedKmh = typeof cur.wind_speed_10m === 'number' ? cur.wind_speed_10m : null;
    const windDirectionDeg = typeof cur.wind_direction_10m === 'number' ? cur.wind_direction_10m : null;
    const precipitationMm = typeof cur.precipitation === 'number' ? cur.precipitation : null;
    const weather = mapWmoCode(code, isDay, precipitationMm);

    try {
      const payload: CachedWeather = {
        timestamp: Date.now(),
        weather,
        temperatureC: temp,
        windSpeedKmh,
        windDirectionDeg,
        precipitationMm,
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }

    return {
      weather,
      temperatureC: temp,
      windSpeedKmh,
      windDirectionDeg,
      precipitationMm,
      festival,
      timeOfDay,
    };
  } catch {
    const fallbackWeather: WeatherKind = timeOfDay === 'night' ? 'clear-night' : 'sunny';
    return {
      weather: fallbackWeather,
      temperatureC: null,
      windSpeedKmh: null,
      windDirectionDeg: null,
      precipitationMm: null,
      festival,
      timeOfDay,
    };
  }
}
