import { getRate, ratesUrl } from '../fx';

function setup(now = 0) {
  const store = new Map<string, string>();
  const deps = {
    fetchJson: jest.fn().mockResolvedValue({
      base: 'EUR',
      date: '2026-10-14',
      rates: { INR: 106.5283, USD: 1.1195 },
    }),
    storage: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
    },
    now: () => now,
  };
  return { deps, store };
}

describe('ratesUrl', () => {
  it('asks for the date of past days and the latest rates for today', () => {
    expect(ratesUrl('EUR', '2026-10-14', '2026-10-18')).toBe(
      'https://api.frankfurter.dev/v1/2026-10-14?base=EUR',
    );
    expect(ratesUrl('EUR', '2026-10-18', '2026-10-18')).toBe(
      'https://api.frankfurter.dev/v1/latest?base=EUR',
    );
  });
});

describe('getRate', () => {
  it('is 1 for the same currency without calling the API', async () => {
    const { deps } = setup();
    await expect(getRate('EUR', 'EUR', '2026-10-14', '2026-10-18', deps)).resolves.toBe(1);
    expect(deps.fetchJson).not.toHaveBeenCalled();
  });

  it('caches all rates of a base per day: one request serves every currency', async () => {
    const { deps } = setup();
    await expect(getRate('EUR', 'INR', '2026-10-14', '2026-10-18', deps)).resolves.toBe(106.5283);
    await expect(getRate('EUR', 'USD', '2026-10-14', '2026-10-18', deps)).resolves.toBe(1.1195);
    expect(deps.fetchJson).toHaveBeenCalledTimes(1);
  });

  it('refreshes today’s rates after a few hours', async () => {
    const { deps } = setup(0);
    await getRate('EUR', 'INR', '2026-10-18', '2026-10-18', deps);
    await getRate('EUR', 'INR', '2026-10-18', '2026-10-18', { ...deps, now: () => 3_600_000 });
    expect(deps.fetchJson).toHaveBeenCalledTimes(1);
    await getRate('EUR', 'INR', '2026-10-18', '2026-10-18', { ...deps, now: () => 7 * 3_600_000 });
    expect(deps.fetchJson).toHaveBeenCalledTimes(2);
  });

  it('fails when the API has no rate, so the expense is saved unconverted', async () => {
    const { deps } = setup();
    await expect(getRate('EUR', 'VND', '2026-10-14', '2026-10-18', deps)).rejects.toThrow(
      'No EUR→VND rate',
    );
  });

  it('fails when offline', async () => {
    const { deps } = setup();
    deps.fetchJson.mockRejectedValueOnce(new Error('Network request failed'));
    await expect(getRate('EUR', 'INR', '2026-10-14', '2026-10-18', deps)).rejects.toThrow();
  });
});
