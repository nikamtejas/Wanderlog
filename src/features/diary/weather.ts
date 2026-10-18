import AsyncStorage from '@react-native-async-storage/async-storage';

import type { IconName } from '@/components/ui';
import { strings } from '@/lib/strings';

import { daysBetween } from '../trips/dates';

const w = strings.diary.weather;

export type DayWeather = { code: number; max: number; min: number };

/** The forecast API covers roughly the last 3 months; older days come from the archive. */
const FORECAST_PAST_DAYS = 80;
const FORECAST_FUTURE_DAYS = 15;
/** Past days never change; today's and future weather is refreshed after a few hours. */
const LIVE_TTL_MS = 3 * 60 * 60 * 1000;
const CACHE_PREFIX = 'wanderlog.weather.v1:';

type WeatherKind = { label: string; icon: IconName };

/** WMO weather codes (as used by Open-Meteo) → label and icon. */
export function describeWeather(code: number): WeatherKind {
  if (code === 0) return { label: w.clear, icon: 'sunny-outline' };
  if (code <= 2) return { label: w.partlyCloudy, icon: 'partly-sunny-outline' };
  if (code === 3) return { label: w.cloudy, icon: 'cloudy-outline' };
  if (code === 45 || code === 48) return { label: w.fog, icon: 'cloudy-outline' };
  if (code >= 51 && code <= 57) return { label: w.drizzle, icon: 'rainy-outline' };
  if (code >= 61 && code <= 67) return { label: w.rain, icon: 'rainy-outline' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: w.snow, icon: 'snow-outline' };
  }
  if (code >= 80 && code <= 82) return { label: w.showers, icon: 'rainy-outline' };
  if (code >= 95) return { label: w.thunderstorm, icon: 'thunderstorm-outline' };
  return { label: w.cloudy, icon: 'cloudy-outline' };
}

/** Rounded to ~1 km so nearby steps share a cache entry (and we never send exact spots). */
const round = (value: number) => Math.round(value * 100) / 100;

/** Open-Meteo URL for one day's weather; null when the day is too far in the future. */
export function weatherUrl(lat: number, lng: number, date: string, today: string): string | null {
  const age = daysBetween(date, today); // > 0 = in the past
  if (age < -FORECAST_FUTURE_DAYS) return null;
  const host =
    age > FORECAST_PAST_DAYS
      ? 'https://archive-api.open-meteo.com/v1/archive'
      : 'https://api.open-meteo.com/v1/forecast';
  const params = new URLSearchParams({
    latitude: String(round(lat)),
    longitude: String(round(lng)),
    start_date: date,
    end_date: date,
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
  });
  return `${host}?${params.toString()}`;
}

type OpenMeteoDaily = {
  daily?: {
    weather_code?: (number | null)[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
  };
};

export function parseWeather(json: OpenMeteoDaily): DayWeather | null {
  const code = json.daily?.weather_code?.[0];
  const max = json.daily?.temperature_2m_max?.[0];
  const min = json.daily?.temperature_2m_min?.[0];
  if (code == null || max == null || min == null) return null;
  return { code, max: Math.round(max), min: Math.round(min) };
}

type CacheEntry = { weather: DayWeather | null; savedAt: number };

export function cacheKey(lat: number, lng: number, date: string): string {
  return `${CACHE_PREFIX}${round(lat)},${round(lng)},${date}`;
}

export function isFresh(entry: CacheEntry, date: string, today: string, now: number): boolean {
  const isPast = daysBetween(date, today) > 0;
  return isPast ? entry.weather !== null : now - entry.savedAt < LIVE_TTL_MS;
}

type WeatherDeps = {
  fetchJson: (url: string) => Promise<OpenMeteoDaily>;
  storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;
  now: () => number;
};

const defaultDeps: WeatherDeps = {
  fetchJson: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Open-Meteo ${response.status}`);
    return (await response.json()) as OpenMeteoDaily;
  },
  storage: AsyncStorage,
  now: Date.now,
};

/** One day's weather at a place, cached on the device. Never throws for cache problems. */
export async function fetchDayWeather(
  lat: number,
  lng: number,
  date: string,
  today: string,
  deps: WeatherDeps = defaultDeps,
): Promise<DayWeather | null> {
  const key = cacheKey(lat, lng, date);
  try {
    const cached = await deps.storage.getItem(key);
    if (cached) {
      const entry = JSON.parse(cached) as CacheEntry;
      if (isFresh(entry, date, today, deps.now())) return entry.weather;
    }
  } catch {
    // A broken cache entry is simply refetched.
  }

  const url = weatherUrl(lat, lng, date, today);
  if (!url) return null;
  const weather = parseWeather(await deps.fetchJson(url));
  const entry: CacheEntry = { weather, savedAt: deps.now() };
  await deps.storage.setItem(key, JSON.stringify(entry)).catch(() => undefined);
  return weather;
}
