import { createCache } from '../../steps/nominatim';
import {
  createOverpassClient,
  formatDistance,
  overpassQuery,
  roundPoint,
  toNearbyPlaces,
} from '../overpass';

const lisbon = { lat: 38.7114, lng: -9.13 };

describe('roundPoint and overpassQuery', () => {
  it('sends only a ~100 m rounded point', () => {
    expect(roundPoint(38.71149, -9.13049)).toEqual({ lat: 38.711, lng: -9.13 });
  });

  it('builds one clause per filter with the category radius', () => {
    const query = overpassQuery('atm', 38.711, -9.13);
    expect(query).toBe(
      '[out:json][timeout:20];(nwr["amenity"="atm"](around:1500,38.711,-9.13);' +
        'nwr["amenity"="bank"]["atm"="yes"](around:1500,38.711,-9.13););out center tags 60;',
    );
  });
});

describe('toNearbyPlaces', () => {
  it('keeps named places, uses way centres, sorts by distance', () => {
    const places = toNearbyPlaces(
      [
        { type: 'node', id: 1, lat: 38.72, lon: -9.13, tags: { name: 'Far café' } },
        {
          type: 'way',
          id: 2,
          center: { lat: 38.7115, lon: -9.1301 },
          tags: { name: 'Near café', opening_hours: 'Mo-Su 08:00-20:00' },
        },
        { type: 'node', id: 3, lat: 38.7114, lon: -9.13 },
        { type: 'node', id: 1, lat: 38.72, lon: -9.13, tags: { name: 'Far café' } },
      ],
      lisbon,
    );
    expect(places.map((p) => p.name)).toEqual(['Near café', 'Far café']);
    expect(places[0]).toMatchObject({ id: 'way/2', openingHours: 'Mo-Su 08:00-20:00' });
    expect(places[0]!.distanceM).toBeLessThan(20);
    expect(places[1]!.distanceM).toBeGreaterThan(900);
  });
});

describe('createOverpassClient', () => {
  const response = (elements: unknown[]) =>
    ({ ok: true, status: 200, json: async () => ({ elements }) }) as Response;

  function setup() {
    const store = new Map<string, string>();
    const fetch = jest.fn(async () =>
      response([{ type: 'node', id: 9, lat: 38.7114, lon: -9.13, tags: { name: 'Farmácia' } }]),
    );
    const client = createOverpassClient({
      fetch,
      schedule: (task) => task(),
      memory: createCache(10, 1000),
      storage: {
        getItem: async (key: string) => store.get(key) ?? null,
        setItem: async (key: string, value: string) => void store.set(key, value),
      },
      now: () => 0,
    });
    return { client, fetch, store };
  }

  it('asks once for the same place and category, then answers from the cache', async () => {
    const { client, fetch } = setup();
    const [a, b] = await Promise.all([
      client.nearby('pharmacy', 38.71149, -9.13001),
      client.nearby('pharmacy', 38.71141, -9.12998),
    ]);
    expect(a).toEqual(b);
    await client.nearby('pharmacy', 38.7114, -9.13);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [, init] = fetch.mock.calls[0] as unknown as [
      string,
      { body: string; headers: Record<string, string> },
    ];
    expect(init.headers['User-Agent']).toMatch(/^Wanderlog/);
    expect(decodeURIComponent(init.body)).toContain('around:2000,38.711,-9.13');
  });

  it('keeps results on the device for the next app start', async () => {
    const { client, store } = setup();
    await client.nearby('pharmacy', 38.7114, -9.13);
    expect([...store.keys()]).toEqual(['wanderlog.overpass.v1:pharmacy:38.711,-9.13']);
  });

  it('reports a failed request', async () => {
    const client = createOverpassClient({
      fetch: async () => ({ ok: false, status: 429 }) as Response,
      schedule: (task) => task(),
      storage: { getItem: async () => null, setItem: async () => undefined },
    });
    await expect(client.nearby('food', 1, 1)).rejects.toMatchObject({ status: 429 });
  });
});

describe('formatDistance', () => {
  it('uses metres up close and kilometres further away', () => {
    expect(formatDistance(4)).toBe('10 m');
    expect(formatDistance(84)).toBe('80 m');
    expect(formatDistance(1449)).toBe('1.4 km');
    expect(formatDistance(12400)).toBe('12 km');
  });
});
