export type WeatherKind = 'sunny' | 'clear-night' | 'cloudy' | 'rain' | 'thunder' | 'fog' | 'snow';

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

export interface AtmosphereState {
  weather: WeatherKind | null;
  temperatureC: number | null;
  festival: FestivalKind;
  timeOfDay: TimeOfDay;
}

export function getTimeOfDay(date: Date = new Date()): TimeOfDay {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 20) return 'evening';
  return 'night';
}

const CACHE_KEY = 'scorpio_weather_atmosphere_v1';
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
}

function mapWmoCode(code: number, isDay: boolean): WeatherKind {
  if (code === 0) return isDay ? 'sunny' : 'clear-night';
  if (code >= 1 && code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'thunder';
  return isDay ? 'sunny' : 'clear-night';
}

export function detectFestival(date: Date = new Date()): FestivalKind {
  const m = date.getMonth() + 1; // 1-12
  const d = date.getDate();

  if ((m === 12 && d === 31) || (m === 1 && d <= 2)) return 'new-year';
  if (m === 1 && d >= 25 && d <= 27) return 'republic-day';
  if (m === 8 && d >= 14 && d <= 16) return 'independence-day';
  if (m === 12 && d >= 22 && d <= 26) return 'christmas';
  // Approximate recurring windows for major Indian festivals
  if (m === 3 && d >= 10 && d <= 28) return 'holi';
  if (m === 10 && d >= 1 && d <= 15) return 'navratri';
  if ((m === 10 && d >= 18) || (m === 11 && d <= 14)) return 'diwali';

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
    return { weather: cached.weather, temperatureC: cached.temperatureC, festival, timeOfDay };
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
    )}&longitude=${coords.lon.toFixed(3)}&current=temperature_2m,weather_code,is_day`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Weather fetch failed');
    const data = await res.json();
    const code = Number(data?.current?.weather_code ?? 0);
    const isDay = Boolean(data?.current?.is_day ?? 1);
    const temp = typeof data?.current?.temperature_2m === 'number' ? data.current.temperature_2m : null;
    const weather = mapWmoCode(code, isDay);

    try {
      const payload: CachedWeather = { timestamp: Date.now(), weather, temperatureC: temp };
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }

    return { weather, temperatureC: temp, festival, timeOfDay };
  } catch {
    // Graceful fallback: time-of-day only
    const hour = new Date().getHours();
    const fallbackWeather: WeatherKind = hour >= 6 && hour < 19 ? 'sunny' : 'clear-night';
    return { weather: fallbackWeather, temperatureC: null, festival, timeOfDay };
  }
}
