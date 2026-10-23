import { tripStats } from '../story/stats';
import type { FootprintStep, FootprintTrip, ProfileStats } from './types';

/** UN member and observer states, for "12 of 195 countries". */
export const WORLD_COUNTRIES = 195;

/**
 * Lifetime stats for a profile. Trips, days and km count the trips they own (days and km per
 * trip, as on the trip story). Countries count every place they've been that I may see,
 * including steps on group trips. Hidden places add no countries or km, so another person's
 * numbers can be lower than their own.
 */
export function profileStats(
  trips: readonly FootprintTrip[],
  steps: readonly FootprintStep[],
  today: string,
): ProfileStats {
  const stepsByTrip = new Map<string, FootprintStep[]>();
  for (const step of steps) {
    const list = stepsByTrip.get(step.tripId);
    if (list) list.push(step);
    else stepsByTrip.set(step.tripId, [step]);
  }

  let days = 0;
  let km = 0;
  for (const trip of trips) {
    const stats = tripStats(trip, stepsByTrip.get(trip.id) ?? [], today);
    days += stats.days;
    km += stats.km;
  }

  return { countries: visitedCountries(steps).length, trips: trips.length, days, km };
}

/** Upper-case country codes, most visited first. */
export function visitedCountries(steps: readonly Pick<FootprintStep, 'countryCode'>[]): string[] {
  const counts = new Map<string, number>();
  for (const step of steps) {
    if (!step.countryCode) continue;
    const code = step.countryCode.toUpperCase();
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([code]) => code);
}

/** "1.2k" for big numbers so four stats fit on one row. */
export function compactNumber(value: number): string {
  if (value < 10_000) return new Intl.NumberFormat('en').format(value);
  return `${(value / 1000).toFixed(value < 100_000 ? 1 : 0).replace(/\.0$/, '')}k`;
}
