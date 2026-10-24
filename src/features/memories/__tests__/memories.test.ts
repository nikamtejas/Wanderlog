import { milestoneToCelebrate, reachedMilestones } from '../milestones';
import { buildWrapped, daysInYear, wrappedYears } from '../wrapped';

describe('milestones', () => {
  it('lists what the stats have reached', () => {
    expect(reachedMilestones({ trips: 1, countries: 1, km: 0, days: 3, places: 4 })).toEqual([
      'first_trip',
      'first_country',
    ]);
    expect(
      reachedMilestones({ trips: 12, countries: 11, km: 12_000, days: 90, places: 150 }),
    ).toEqual([
      'first_trip',
      'first_country',
      'countries_5',
      'trips_10',
      'km_1000',
      'places_100',
      'countries_10',
      'km_10000',
    ]);
  });

  it('celebrates the newest unseen milestone, and nothing the first time', () => {
    expect(milestoneToCelebrate(['first_trip', 'first_country'], null)).toBeNull();
    expect(milestoneToCelebrate(['first_trip', 'first_country'], ['first_trip'])).toBe(
      'first_country',
    );
    expect(milestoneToCelebrate(['first_trip', 'km_1000', 'km_10000'], ['first_trip'])).toBe(
      'km_10000',
    );
    expect(milestoneToCelebrate(['first_trip'], ['first_trip'])).toBeNull();
  });
});

describe('Trip Wrapped', () => {
  const trips = [
    { id: 't1', title: 'New Year in Porto', start_date: '2025-12-28', end_date: '2026-01-03' },
    { id: 't2', title: 'Summer', start_date: '2026-07-01', end_date: '2026-07-21' },
    { id: 't3', title: 'Now', start_date: '2026-10-20', end_date: null },
  ];
  const step = (
    id: string,
    tripId: string,
    month: number,
    day: number,
    lat: number,
    lng: number,
    cc: string,
  ) => ({
    id,
    tripId,
    lat,
    lng,
    countryCode: cc,
    arrivedAt: new Date(2026, month, day, 12).toISOString(),
  });
  const steps = [
    step('a', 't1', 0, 2, 41.15, -8.61, 'PT'),
    step('b', 't2', 6, 2, 38.71, -9.13, 'PT'),
    step('c', 't2', 6, 9, 37.39, -5.98, 'ES'),
    step('d', 't2', 6, 15, 36.72, -4.42, 'ES'),
    step('e', 't3', 9, 21, 48.85, 2.35, 'FR'),
  ];

  it('clips trips to the year and counts ongoing ones up to today', () => {
    expect(daysInYear(trips[0]!, 2026, '2026-10-24')).toBe(3);
    expect(daysInYear(trips[0]!, 2025, '2026-10-24')).toBe(4);
    expect(daysInYear(trips[2]!, 2026, '2026-10-24')).toBe(5);
    expect(daysInYear(trips[1]!, 2025, '2026-10-24')).toBe(0);
  });

  it('lists years with trips, newest first', () => {
    expect(wrappedYears(trips, '2026-10-24')).toEqual([2026, 2025]);
  });

  it('sums up the year', () => {
    const wrapped = buildWrapped(2026, trips, steps, '2026-10-24');
    expect(wrapped).toMatchObject({
      year: 2026,
      trips: 3,
      days: 3 + 21 + 5,
      places: 5,
      // Most visited first; a tie keeps the order they were first visited.
      countries: ['PT', 'ES', 'FR'],
      longestTrip: { id: 't2', title: 'Summer', days: 21 },
      busiestMonth: 6,
    });
    // Lisbon → Seville → Málaga on the summer trip; distance only within a trip.
    expect(wrapped.km).toBeGreaterThan(450);
    expect(wrapped.km).toBeLessThan(650);
  });

  it('handles an empty year', () => {
    expect(buildWrapped(2024, trips, steps, '2026-10-24')).toMatchObject({
      trips: 0,
      days: 0,
      km: 0,
      countries: [],
      longestTrip: null,
      busiestMonth: null,
    });
  });
});
