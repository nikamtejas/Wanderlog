import AsyncStorage from '@react-native-async-storage/async-storage';

import { daysBetween } from '../trips/dates';

const API = 'https://api.frankfurter.dev/v1';
const CACHE_PREFIX = 'wanderlog.fx.v1:';
/** Rates for today (or the future) are refreshed; published ECB rates never change. */
const LIVE_TTL_MS = 6 * 60 * 60 * 1000;

type RatesResponse = { base: string; date: string; rates: Record<string, number> };
type CacheEntry = { rates: Record<string, number>; savedAt: number };

type FxDeps = {
  fetchJson: (url: string) => Promise<RatesResponse>;
  storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;
  now: () => number;
};

const defaultDeps: FxDeps = {
  fetchJson: async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Frankfurter ${response.status}`);
    return (await response.json()) as RatesResponse;
  },
  storage: AsyncStorage,
  now: Date.now,
};

/** Frankfurter URL for all rates from `base` on `date`; the latest rates for today and later. */
export function ratesUrl(base: string, date: string, today: string): string {
  // Weekends and holidays return the last working day's rates, which is what we want.
  const path = daysBetween(date, today) > 0 ? date : 'latest';
  return `${API}/${path}?base=${base}`;
}

/**
 * How many `to` one `from` is worth on `date` (e.g. 1 EUR = 106.53 INR).
 * One request per base currency per day; the answer is cached on the device.
 */
export async function getRate(
  from: string,
  to: string,
  date: string,
  today: string,
  deps: FxDeps = defaultDeps,
): Promise<number> {
  if (from === to) return 1;
  const isPast = daysBetween(date, today) > 0;
  const key = `${CACHE_PREFIX}${isPast ? date : 'latest'}:${from}`;

  try {
    const cached = await deps.storage.getItem(key);
    if (cached) {
      const entry = JSON.parse(cached) as CacheEntry;
      const rate = entry.rates[to];
      if (rate && (isPast || deps.now() - entry.savedAt < LIVE_TTL_MS)) return rate;
    }
  } catch {
    // A broken cache entry is simply refetched.
  }

  const response = await deps.fetchJson(ratesUrl(from, date, today));
  const rate = response.rates[to];
  if (!rate) throw new Error(`No ${from}→${to} rate for ${date}`);
  const entry: CacheEntry = { rates: response.rates, savedAt: deps.now() };
  await deps.storage.setItem(key, JSON.stringify(entry)).catch(() => undefined);
  return rate;
}
