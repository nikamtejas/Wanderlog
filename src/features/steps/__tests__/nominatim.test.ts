import {
  createCache,
  createNominatimClient,
  createRateLimiter,
  NominatimError,
  normalizeQuery,
  toPlace,
  type NominatimResult,
} from '../nominatim';

/** A fake clock: `wait` advances time instead of sleeping. */
function fakeClock(start = 0) {
  let time = start;
  const waits: number[] = [];
  return {
    now: () => time,
    wait: async (ms: number) => {
      waits.push(ms);
      time += ms;
    },
    advance: (ms: number) => {
      time += ms;
    },
    waits,
  };
}

describe('createRateLimiter', () => {
  it('starts requests at least 1 second apart', async () => {
    const clock = fakeClock(10_000);
    const schedule = createRateLimiter(1000, clock);
    const starts: number[] = [];
    const task = async () => {
      starts.push(clock.now());
    };

    await Promise.all([schedule(task), schedule(task), schedule(task)]);

    expect(starts).toEqual([10_000, 11_000, 12_000]);
  });

  it('does not wait when the last request was long enough ago', async () => {
    const clock = fakeClock(10_000);
    const schedule = createRateLimiter(1000, clock);
    await schedule(async () => undefined);
    clock.advance(5000);
    await schedule(async () => undefined);
    expect(clock.waits).toEqual([]);
  });

  it('only waits for the remaining part of the interval', async () => {
    const clock = fakeClock(10_000);
    const schedule = createRateLimiter(1000, clock);
    await schedule(async () => undefined);
    clock.advance(300);
    await schedule(async () => undefined);
    expect(clock.waits).toEqual([700]);
  });

  it('keeps going after a failed request', async () => {
    const clock = fakeClock();
    const schedule = createRateLimiter(1000, clock);
    const failed = schedule(async () => {
      throw new Error('boom');
    });
    const next = schedule(async () => 'ok');
    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBe('ok');
  });

  it('returns each task’s own result', async () => {
    const schedule = createRateLimiter(1000, fakeClock());
    await expect(Promise.all([schedule(async () => 1), schedule(async () => 2)])).resolves.toEqual([
      1, 2,
    ]);
  });
});

describe('createCache', () => {
  it('expires entries after the TTL', () => {
    let now = 0;
    const cache = createCache<string>(10, 1000, () => now);
    cache.set('a', 'x');
    now = 999;
    expect(cache.get('a')).toBe('x');
    now = 1000;
    expect(cache.get('a')).toBeUndefined();
  });

  it('evicts the least recently used entry when full', () => {
    const cache = createCache<number>(2, 60_000);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a'); // a is now more recent than b
    cache.set('c', 3);
    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(3);
  });
});

const porto: NominatimResult = {
  place_id: 42,
  lat: '41.1406',
  lon: '-8.6110',
  name: 'Ribeira',
  display_name: 'Ribeira, Porto, Portugal',
  address: { suburb: 'Ribeira', city: 'Porto', country_code: 'pt' },
};

const okResponse = (body: unknown) =>
  ({ ok: true, status: 200, json: async () => body }) as Response;

describe('toPlace', () => {
  it('maps coordinates, name and an upper-case country code', () => {
    expect(toPlace(porto)).toEqual({
      id: '42',
      name: 'Ribeira',
      address: 'Ribeira, Porto, Portugal',
      lat: 41.1406,
      lng: -8.611,
      countryCode: 'PT',
    });
  });

  it('falls back to the locality, then the first part of the address', () => {
    expect(toPlace({ ...porto, name: '' }).name).toBe('Porto');
    expect(toPlace({ ...porto, name: undefined, address: {} }).name).toBe('Ribeira');
  });
});

describe('createNominatimClient', () => {
  const setup = () => {
    const fetch = jest.fn(async (_url: string, _init: { headers: Record<string, string> }) =>
      okResponse([porto]),
    );
    const client = createNominatimClient({
      fetch,
      schedule: createRateLimiter(1000, fakeClock()),
    });
    return { fetch, client };
  };

  it('sends an identifying User-Agent and the query', async () => {
    const { fetch, client } = setup();
    await client.search('Porto');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toContain('https://nominatim.openstreetmap.org/search?');
    expect(url).toContain('q=porto');
    expect(url).toContain('format=jsonv2');
    expect(init.headers['User-Agent']).toMatch(/^Wanderlog\//);
  });

  it('serves repeated searches from the cache, ignoring case and spacing', async () => {
    const { fetch, client } = setup();
    await client.search('Porto');
    await client.search('  porto ');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('shares one request between identical searches in flight', async () => {
    const { fetch, client } = setup();
    await Promise.all([client.search('Lisbon'), client.search('lisbon')]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not call the API for an empty query', async () => {
    const { fetch, client } = setup();
    await expect(client.search('   ')).resolves.toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('throws NominatimError with the status on failure, and does not cache it', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) })
      .mockResolvedValueOnce(okResponse([porto]));
    const client = createNominatimClient({ fetch, schedule: createRateLimiter(0, fakeClock()) });

    await expect(client.search('Porto')).rejects.toEqual(new NominatimError(429));
    await expect(client.search('Porto')).resolves.toHaveLength(1);
  });

  it('reverse returns the nearest place, or null over open water', async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(okResponse(porto))
      .mockResolvedValueOnce(okResponse({ error: 'Unable to geocode' }));
    const client = createNominatimClient({ fetch, schedule: createRateLimiter(0, fakeClock()) });

    await expect(client.reverse(41.1406, -8.611)).resolves.toMatchObject({ name: 'Ribeira' });
    await expect(client.reverse(0, -30)).resolves.toBeNull();
  });
});

describe('normalizeQuery', () => {
  it('trims, lower-cases and collapses spaces', () => {
    expect(normalizeQuery('  Café   de  Flore ')).toBe('café de flore');
  });
});
