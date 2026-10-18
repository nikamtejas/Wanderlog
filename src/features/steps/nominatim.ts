import type { Place } from './types';

/**
 * OpenStreetMap Nominatim client, following its usage policy
 * (https://operations.osmfoundation.org/policies/nominatim/):
 * - at most 1 request per second across the whole app
 * - an identifying User-Agent
 * - results cached, identical requests shared
 * - no search-as-you-type: callers search when the user submits
 */

const BASE_URL = 'https://nominatim.openstreetmap.org';
const USER_AGENT = 'Wanderlog/1.0 (https://github.com/nikamtejas/wanderlog)';
const MIN_INTERVAL_MS = 1000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 200;

export class NominatimError extends Error {
  constructor(readonly status: number) {
    super(`Nominatim request failed with status ${status}`);
    this.name = 'NominatimError';
  }
}

type Clock = { now: () => number; wait: (ms: number) => Promise<void> };

const realClock: Clock = {
  now: () => Date.now(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/** Runs tasks one at a time, starting each at least `intervalMs` after the previous one started. */
export function createRateLimiter(intervalMs: number, clock: Clock = realClock) {
  let nextStart = 0;
  let queue: Promise<unknown> = Promise.resolve();

  return function schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      const delay = nextStart - clock.now();
      if (delay > 0) await clock.wait(delay);
      nextStart = clock.now() + intervalMs;
      return task();
    });
    // A failed task must not block the ones queued after it.
    queue = run.catch(() => undefined);
    return run;
  };
}

/** Small LRU cache with expiry. */
export function createCache<T>(maxEntries: number, ttlMs: number, now: () => number = Date.now) {
  const entries = new Map<string, { value: T; expires: number }>();

  return {
    get(key: string): T | undefined {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expires <= now()) {
        entries.delete(key);
        return undefined;
      }
      // Re-insert to mark as recently used.
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key: string, value: T) {
      entries.delete(key);
      entries.set(key, { value, expires: now() + ttlMs });
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
    },
  };
}

/** The fields we use from Nominatim's jsonv2 format. */
export type NominatimResult = {
  place_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  address?: Record<string, string | undefined>;
};

const localityKeys = ['city', 'town', 'village', 'hamlet', 'suburb', 'county', 'state'] as const;

export function toPlace(result: NominatimResult): Place {
  const address = result.address ?? {};
  const locality = localityKeys.map((key) => address[key]).find(Boolean);
  const name = result.name?.trim() || locality || result.display_name.split(',')[0]?.trim() || '';
  return {
    id: String(result.place_id),
    name,
    address: result.display_name,
    lat: Number(result.lat),
    lng: Number(result.lon),
    countryCode: address.country_code ? address.country_code.toUpperCase() : null,
  };
}

/** Lower-cased, trimmed, single-spaced, so "  Porto " and "porto" share a cache entry. */
export const normalizeQuery = (query: string) => query.trim().toLowerCase().replace(/\s+/g, ' ');

type Fetch = (url: string, init: { headers: Record<string, string> }) => Promise<Response>;

export function createNominatimClient({
  fetch: fetchFn = (url, init) => fetch(url, init),
  schedule = createRateLimiter(MIN_INTERVAL_MS),
  cache = createCache<Place[]>(CACHE_MAX_ENTRIES, CACHE_TTL_MS),
  language = 'en',
}: {
  fetch?: Fetch;
  schedule?: ReturnType<typeof createRateLimiter>;
  cache?: ReturnType<typeof createCache<Place[]>>;
  language?: string;
} = {}) {
  const inFlight = new Map<string, Promise<Place[]>>();

  const request = (key: string, path: string, params: Record<string, string>) => {
    const cached = cache.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = inFlight.get(key);
    if (pending) return pending;

    const query = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', ...params });
    const promise = schedule(async () => {
      const response = await fetchFn(`${BASE_URL}/${path}?${query.toString()}`, {
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': language },
      });
      if (!response.ok) throw new NominatimError(response.status);
      const body: unknown = await response.json();
      const results = (Array.isArray(body) ? body : [body]) as NominatimResult[];
      // Reverse lookups over open sea return { error: "Unable to geocode" }.
      return results.filter((result) => result.lat && result.lon).map(toPlace);
    })
      .then((places) => {
        cache.set(key, places);
        return places;
      })
      .finally(() => inFlight.delete(key));

    inFlight.set(key, promise);
    return promise;
  };

  return {
    search(query: string): Promise<Place[]> {
      const normalized = normalizeQuery(query);
      if (!normalized) return Promise.resolve([]);
      return request(`search:${normalized}`, 'search', { q: normalized, limit: '8' });
    },
    /** The nearest named place, or null over open water. */
    async reverse(lat: number, lng: number): Promise<Place | null> {
      // ~100 m precision is plenty for naming a place and keeps the cache useful.
      const key = `reverse:${lat.toFixed(3)},${lng.toFixed(3)}`;
      const places = await request(key, 'reverse', {
        lat: lat.toFixed(5),
        lon: lng.toFixed(5),
        zoom: '16',
      });
      return places[0] ?? null;
    },
  };
}

/** Shared app-wide so every search goes through the same 1 request/second limit. */
export const nominatim = createNominatimClient();
