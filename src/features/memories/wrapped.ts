import type { FootprintStep } from '../profiles/types';
import { visitedCountries } from '../profiles/stats';
import { haversineKm } from '../story/stats';
import { daysBetween, toISODate } from '../trips/dates';

// Trip Wrapped: my travel year in a few numbers. Pure, from my own trips and steps.

export type WrappedTrip = {
  id: string;
  title: string;
  start_date: string;
  end_date: string | null;
};

export type Wrapped = {
  year: number;
  trips: number;
  /** Days on the road that year (trips clipped to the year; ongoing trips up to today). */
  days: number;
  km: number;
  places: number;
  /** Most visited first. */
  countries: string[];
  longestTrip: { id: string; title: string; days: number } | null;
  /** The month with the most new places (0 = January), or null without places. */
  busiestMonth: number | null;
};

/** The days of a trip that fall in `year`, inclusive; 0 when it doesn't touch the year. */
export function daysInYear(
  trip: Pick<WrappedTrip, 'start_date' | 'end_date'>,
  year: number,
  today: string,
): number {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const end = trip.end_date ?? today;
  const from = trip.start_date > first ? trip.start_date : first;
  const to = end < last ? end : last;
  return to < from ? 0 : daysBetween(from, to) + 1;
}

/** Years with at least one trip, newest first. */
export function wrappedYears(
  trips: readonly Pick<WrappedTrip, 'start_date' | 'end_date'>[],
  today: string,
): number[] {
  const years = new Set<number>();
  const thisYear = Number(today.slice(0, 4));
  for (const trip of trips) {
    const start = Number(trip.start_date.slice(0, 4));
    const end = Number((trip.end_date ?? today).slice(0, 4));
    for (let year = start; year <= Math.min(end, thisYear); year += 1) years.add(year);
  }
  return [...years].sort((a, b) => b - a);
}

export function buildWrapped(
  year: number,
  trips: readonly WrappedTrip[],
  steps: readonly FootprintStep[],
  today: string,
): Wrapped {
  const inYear = steps.filter((step) => new Date(step.arrivedAt).getFullYear() === year);
  const tripDays = trips
    .map((trip) => ({ trip, days: daysInYear(trip, year, today) }))
    .filter(({ days }) => days > 0);

  let km = 0;
  const byTrip = new Map<string, FootprintStep[]>();
  for (const step of inYear) byTrip.set(step.tripId, [...(byTrip.get(step.tripId) ?? []), step]);
  for (const list of byTrip.values()) {
    const located = [...list]
      .sort((a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt))
      .filter(
        (step): step is FootprintStep & { lat: number; lng: number } =>
          step.lat !== null && step.lng !== null,
      );
    for (let i = 1; i < located.length; i += 1) km += haversineKm(located[i - 1]!, located[i]!);
  }

  const months = new Array<number>(12).fill(0);
  for (const step of inYear) months[new Date(step.arrivedAt).getMonth()]! += 1;
  const busiest = Math.max(...months);

  const longest = tripDays.reduce<(typeof tripDays)[number] | null>(
    (best, entry) => (!best || entry.days > best.days ? entry : best),
    null,
  );

  return {
    year,
    trips: tripDays.length,
    days: tripDays.reduce((sum, { days }) => sum + days, 0),
    km: Math.round(km),
    places: inYear.length,
    countries: visitedCountries(inYear),
    longestTrip: longest
      ? { id: longest.trip.id, title: longest.trip.title, days: longest.days }
      : null,
    busiestMonth: busiest > 0 ? months.indexOf(busiest) : null,
  };
}

/** Today as 'YYYY-MM-DD' in the phone's time zone. */
export const todayISO = () => toISODate(new Date());
