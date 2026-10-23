import { daysBetween, toISODate } from '../trips/dates';
import { hasLocation, type StoryStep } from './types';

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance between two points in km. */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type TripStats = { days: number; countries: number; km: number; places: number };

/**
 * "12 days · 3 countries · 1,240 km". Days run from the start to the end date (or the last
 * step, or today for an ongoing trip). Distance is straight lines between consecutive steps
 * the viewer may see: blurred or hidden places make it approximate for other people.
 */
export function tripStats(
  trip: { start_date: string; end_date: string | null },
  steps: readonly Pick<StoryStep, 'arrivedAt' | 'countryCode' | 'lat' | 'lng'>[],
  today: string,
): TripStats {
  const sorted = [...steps].sort((a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt));
  const lastStepDate = sorted.length
    ? toISODate(new Date(sorted[sorted.length - 1]!.arrivedAt))
    : trip.start_date;
  const lastDate = trip.end_date ?? (lastStepDate > today ? lastStepDate : today);
  const days = Math.max(daysBetween(trip.start_date, lastDate) + 1, 1);

  const countries = new Set(sorted.map((step) => step.countryCode).filter(Boolean)).size;

  let km = 0;
  const located = sorted.filter(hasLocation);
  for (let i = 1; i < located.length; i += 1) {
    km += haversineKm(located[i - 1]!, located[i]!);
  }

  return { days, countries, km: Math.round(km), places: sorted.length };
}

const kmFormat = new Intl.NumberFormat('en');
export const formatKm = (km: number) => kmFormat.format(km);
