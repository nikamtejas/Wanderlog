import { avatarKey, parseUploadRequest } from '../../../../supabase/functions/_shared/media';
import { compactNumber, profileStats, visitedCountries } from '../stats';
import type { FootprintStep } from '../types';
import { cleanUsername, toProfileColumns, validateProfile } from '../validation';

const step = (
  id: string,
  tripId: string,
  arrivedAt: string,
  countryCode: string | null,
  lat: number | null = null,
  lng: number | null = null,
): FootprintStep => ({ id, tripId, arrivedAt, countryCode, lat, lng });

describe('profileStats', () => {
  const trips = [
    { id: 'lisbon', start_date: '2026-05-01', end_date: '2026-05-03' },
    { id: 'japan', start_date: '2026-09-10', end_date: '2026-09-19' },
  ];

  it('adds up days and km per trip and counts countries once', () => {
    const steps = [
      step('a', 'lisbon', '2026-05-01T10:00:00Z', 'pt', 38.7223, -9.1393),
      step('b', 'lisbon', '2026-05-02T10:00:00Z', 'PT', 41.1579, -8.6291),
      step('c', 'japan', '2026-09-10T10:00:00Z', 'JP', 35.6762, 139.6503),
    ];
    const stats = profileStats(trips, steps, '2026-10-23');
    expect(stats.trips).toBe(2);
    expect(stats.days).toBe(3 + 10);
    expect(stats.countries).toBe(2);
    // Lisbon → Porto is about 274 km; one place in Japan adds nothing.
    expect(stats.km).toBeGreaterThan(260);
    expect(stats.km).toBeLessThan(290);
  });

  it('counts an ongoing trip up to today', () => {
    const stats = profileStats(
      [{ id: 't', start_date: '2026-10-20', end_date: null }],
      [],
      '2026-10-23',
    );
    expect(stats.days).toBe(4);
  });

  it('ignores hidden places for km and steps on trips they do not own for days', () => {
    const steps = [
      step('a', 'lisbon', '2026-05-01T10:00:00Z', null),
      step('b', 'lisbon', '2026-05-02T10:00:00Z', null),
      step('c', 'group-trip', '2026-06-01T10:00:00Z', 'ES', 40.4, -3.7),
    ];
    const stats = profileStats(trips.slice(0, 1), steps, '2026-10-23');
    expect(stats).toEqual({ trips: 1, days: 3, km: 0, countries: 1 });
  });

  it('is all zeros for someone with nothing shared', () => {
    expect(profileStats([], [], '2026-10-23')).toEqual({ trips: 0, days: 0, km: 0, countries: 0 });
  });
});

describe('visitedCountries', () => {
  it('orders by most visited and upper-cases codes', () => {
    expect(
      visitedCountries([
        { countryCode: 'jp' },
        { countryCode: 'PT' },
        { countryCode: 'JP' },
        { countryCode: null },
      ]),
    ).toEqual(['JP', 'PT']);
  });
});

describe('compactNumber', () => {
  it('keeps small numbers exact and shortens big ones', () => {
    expect(compactNumber(0)).toBe('0');
    expect(compactNumber(9_999)).toBe('9,999');
    expect(compactNumber(12_400)).toBe('12.4k');
    expect(compactNumber(40_000)).toBe('40k');
    expect(compactNumber(123_456)).toBe('123k');
  });
});

describe('validateProfile', () => {
  const valid = { displayName: 'Ana', username: 'ana_lisboa', bio: '', avatarUrl: null };

  it('accepts a normal profile and an empty username', () => {
    expect(validateProfile(valid)).toEqual({});
    expect(validateProfile({ ...valid, username: '' })).toEqual({});
    expect(validateProfile({ ...valid, username: '@ana_lisboa' })).toEqual({});
  });

  it('rejects usernames the database would refuse', () => {
    for (const username of ['ab', 'ana lisboa', 'ana-l', 'a'.repeat(31), 'añа']) {
      expect(validateProfile({ ...valid, username }).username).toEqual(expect.any(String));
    }
  });

  it('enforces name and bio lengths', () => {
    expect(validateProfile({ ...valid, displayName: 'a'.repeat(81) }).displayName).toBeDefined();
    expect(validateProfile({ ...valid, bio: 'a'.repeat(501) }).bio).toBeDefined();
    expect(validateProfile({ ...valid, bio: `  ${'a'.repeat(500)}  ` })).toEqual({});
  });

  it('trims and stores empty fields as null', () => {
    expect(cleanUsername(' @Ana_1 ')).toBe('Ana_1');
    expect(
      toProfileColumns({ displayName: '  ', username: ' @Ana_1 ', bio: ' Hi ', avatarUrl: null }),
    ).toEqual({ display_name: null, username: 'Ana_1', bio: 'Hi', avatar_url: null });
  });
});

describe('avatar uploads', () => {
  it('accepts only JPEG avatars, with no trip', () => {
    expect(parseUploadRequest({ kind: 'avatar', contentType: 'image/jpeg' })).toEqual({
      kind: 'avatar',
      contentType: 'image/jpeg',
    });
    expect(parseUploadRequest({ kind: 'avatar', contentType: 'image/png' })).toEqual(
      expect.any(String),
    );
    expect(parseUploadRequest({ kind: 'avatar', contentType: 'text/html' })).toEqual(
      expect.any(String),
    );
  });

  it('keeps every avatar under the owner’s folder', () => {
    expect(avatarKey('u1', 'a1')).toBe('avatars/u1/a1.jpg');
  });
});
