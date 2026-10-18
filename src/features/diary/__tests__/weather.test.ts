import { strings } from '@/lib/strings';

import { cacheKey, describeWeather, fetchDayWeather, parseWeather, weatherUrl } from '../weather';

const w = strings.diary.weather;

describe('describeWeather', () => {
  it('maps WMO codes to labels', () => {
    expect(describeWeather(0).label).toBe(w.clear);
    expect(describeWeather(2).label).toBe(w.partlyCloudy);
    expect(describeWeather(45).label).toBe(w.fog);
    expect(describeWeather(63).label).toBe(w.rain);
    expect(describeWeather(75).label).toBe(w.snow);
    expect(describeWeather(81).label).toBe(w.showers);
    expect(describeWeather(96).label).toBe(w.thunderstorm);
  });
});

describe('weatherUrl', () => {
  it('uses the forecast API for recent days and rounds the location', () => {
    const url = weatherUrl(38.716891, -9.139123, '2026-10-17', '2026-10-18');
    expect(url).toContain('https://api.open-meteo.com/v1/forecast?');
    expect(url).toContain('latitude=38.72');
    expect(url).toContain('longitude=-9.14');
    expect(url).toContain('start_date=2026-10-17');
    expect(url).toContain('end_date=2026-10-17');
  });

  it('uses the archive for older days and nothing far in the future', () => {
    expect(weatherUrl(0, 0, '2025-01-01', '2026-10-18')).toContain('archive-api.open-meteo.com');
    expect(weatherUrl(0, 0, '2026-12-24', '2026-10-18')).toBeNull();
  });
});

describe('parseWeather', () => {
  it('reads the first day and rounds temperatures', () => {
    expect(
      parseWeather({
        daily: { weather_code: [3], temperature_2m_max: [24.6], temperature_2m_min: [15.2] },
      }),
    ).toEqual({ code: 3, max: 25, min: 15 });
  });

  it('returns null when data is missing', () => {
    expect(parseWeather({})).toBeNull();
    expect(
      parseWeather({
        daily: { weather_code: [null], temperature_2m_max: [1], temperature_2m_min: [0] },
      }),
    ).toBeNull();
  });
});

describe('fetchDayWeather', () => {
  const json = {
    daily: { weather_code: [0], temperature_2m_max: [20], temperature_2m_min: [10] },
  };

  function setup(now = 1_000_000) {
    const store = new Map<string, string>();
    const deps = {
      fetchJson: jest.fn().mockResolvedValue(json),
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

  it('caches past days forever', async () => {
    const { deps } = setup();
    await fetchDayWeather(1, 2, '2026-10-01', '2026-10-18', deps);
    const again = await fetchDayWeather(1, 2, '2026-10-01', '2026-10-18', {
      ...deps,
      now: () => 10 ** 13,
    });
    expect(again).toEqual({ code: 0, max: 20, min: 10 });
    expect(deps.fetchJson).toHaveBeenCalledTimes(1);
  });

  it('refreshes today after a few hours', async () => {
    const { deps } = setup(0);
    await fetchDayWeather(1, 2, '2026-10-18', '2026-10-18', deps);
    await fetchDayWeather(1, 2, '2026-10-18', '2026-10-18', { ...deps, now: () => 60_000 });
    expect(deps.fetchJson).toHaveBeenCalledTimes(1);
    await fetchDayWeather(1, 2, '2026-10-18', '2026-10-18', { ...deps, now: () => 4 * 3_600_000 });
    expect(deps.fetchJson).toHaveBeenCalledTimes(2);
  });

  it('ignores a broken cache entry', async () => {
    const { deps, store } = setup();
    store.set(cacheKey(1, 2, '2026-10-01'), '{not json');
    await expect(fetchDayWeather(1, 2, '2026-10-01', '2026-10-18', deps)).resolves.toEqual({
      code: 0,
      max: 20,
      min: 10,
    });
  });

  it('does not call the API for far-future days', async () => {
    const { deps } = setup();
    await expect(fetchDayWeather(1, 2, '2027-06-01', '2026-10-18', deps)).resolves.toBeNull();
    expect(deps.fetchJson).not.toHaveBeenCalled();
  });
});
