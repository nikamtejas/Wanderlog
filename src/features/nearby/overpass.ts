import AsyncStorage from '@react-native-async-storage/async-storage';

import { createCache, createRateLimiter } from '../steps/nominatim';
import { haversineKm } from '../story/stats';
import { NEARBY_CATEGORIES, type NearbyCategory } from './categories';

/**
 * OpenStreetMap Overpass client for "Nearby", following the public instance's usage policy
 * (https://dev.overpass-api.de/overpass-doc/en/preface/commons.html):
 * - one request at a time, at least 2 seconds apart, across the whole app
 * - an identifying User-Agent
 * - results cached on the device for a week (places don't move), identical requests shared
 * - only a ~100 m rounded point is sent, never the exact place
 */

const ENDPOINT = 'https://overpass-api.de/api/interpreter';
const USER_AGENT = 'Wanderlog/1.0 (https://github.com/nikamtejas/wanderlog)';
const MIN_INTERVAL_MS = 2000;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const STORAGE_PREFIX = 'wanderlog.overpass.v1:';
/** Overpass returns at most this many places per search. */
const RESULT_LIMIT = 60;

export class OverpassError extends Error {
  constructor(readonly status: number) {
    super(`Overpass request failed with status ${status}`);
    this.name = 'OverpassError';
  }
}

export type NearbyPlace = {
  id: string; // 'node/123'
  name: string;
  lat: number;
  lng: number;
  distanceM: number;
  openingHours: string | null;
  phone: string | null;
  website: string | null;
};

type OverpassElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
};

/** ~100 m: enough to find places around, and what goes into the cache key. */
export const roundPoint = (lat: number, lng: number) => ({
  lat: Math.round(lat * 1000) / 1000,
  lng: Math.round(lng * 1000) / 1000,
});

export function overpassQuery(category: NearbyCategory, lat: number, lng: number): string {
  const { filters, radius } = NEARBY_CATEGORIES[category];
  const around = `(around:${radius},${lat},${lng})`;
  const clauses = filters.map((filter) => `nwr${filter}${around};`).join('');
  return `[out:json][timeout:20];(${clauses});out center tags ${RESULT_LIMIT};`;
}

/** Named places with a position, nearest first. The distance is from the rounded point. */
export function toNearbyPlaces(
  elements: readonly OverpassElement[],
  from: { lat: number; lng: number },
): NearbyPlace[] {
  const seen = new Set<string>();
  const places: NearbyPlace[] = [];
  for (const element of elements) {
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    const tags = element.tags ?? {};
    const name = (tags['name:en'] ?? tags.name ?? tags.brand ?? tags.operator)?.trim();
    const id = `${element.type}/${element.id}`;
    if (lat === undefined || lng === undefined || !name || seen.has(id)) continue;
    seen.add(id);
    places.push({
      id,
      name,
      lat,
      lng,
      distanceM: Math.round(haversineKm(from, { lat, lng }) * 1000),
      openingHours: tags.opening_hours ?? null,
      phone: tags.phone ?? tags['contact:phone'] ?? null,
      website: tags.website ?? tags['contact:website'] ?? null,
    });
  }
  return places.sort((a, b) => a.distanceM - b.distanceM || a.name.localeCompare(b.name));
}

type Storage = Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;
type Fetch = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string },
) => Promise<Response>;

export function createOverpassClient({
  fetch: fetchFn = (url, init) => fetch(url, init),
  schedule = createRateLimiter(MIN_INTERVAL_MS),
  memory = createCache<NearbyPlace[]>(100, CACHE_TTL_MS),
  storage = AsyncStorage,
  now = Date.now,
}: {
  fetch?: Fetch;
  schedule?: ReturnType<typeof createRateLimiter>;
  memory?: ReturnType<typeof createCache<NearbyPlace[]>>;
  storage?: Storage;
  now?: () => number;
} = {}) {
  const inFlight = new Map<string, Promise<NearbyPlace[]>>();

  async function fromStorage(key: string): Promise<NearbyPlace[] | undefined> {
    try {
      const saved = await storage.getItem(STORAGE_PREFIX + key);
      if (!saved) return undefined;
      const entry = JSON.parse(saved) as { places: NearbyPlace[]; savedAt: number };
      return now() - entry.savedAt < CACHE_TTL_MS ? entry.places : undefined;
    } catch {
      return undefined;
    }
  }

  return {
    /** Places of one kind around a point, nearest first. */
    nearby(category: NearbyCategory, lat: number, lng: number): Promise<NearbyPlace[]> {
      const point = roundPoint(lat, lng);
      const key = `${category}:${point.lat},${point.lng}`;
      const cached = memory.get(key);
      if (cached) return Promise.resolve(cached);
      const pending = inFlight.get(key);
      if (pending) return pending;

      const promise = (async () => {
        const stored = await fromStorage(key);
        if (stored) return stored;
        const places = await schedule(async () => {
          const response = await fetchFn(ENDPOINT, {
            method: 'POST',
            headers: {
              'User-Agent': USER_AGENT,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: `data=${encodeURIComponent(overpassQuery(category, point.lat, point.lng))}`,
          });
          if (!response.ok) throw new OverpassError(response.status);
          const body = (await response.json()) as { elements?: OverpassElement[] };
          return toNearbyPlaces(body.elements ?? [], point);
        });
        await storage
          .setItem(STORAGE_PREFIX + key, JSON.stringify({ places, savedAt: now() }))
          .catch(() => undefined);
        return places;
      })()
        .then((places) => {
          memory.set(key, places);
          return places;
        })
        .finally(() => inFlight.delete(key));

      inFlight.set(key, promise);
      return promise;
    },
  };
}

/** Shared app-wide so every search goes through the same rate limit. */
export const overpass = createOverpassClient();

/** "80 m", "950 m", "1.4 km", "12 km". */
export function formatDistance(metres: number): string {
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  const km = metres / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
