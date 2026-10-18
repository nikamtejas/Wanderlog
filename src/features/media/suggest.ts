import type { LatLng } from '../steps/geo';
import type { Step } from '../steps/types';
import { toISODate } from '../trips/dates';
import type { PhotoMeta } from './exif';

/** A photo this close to a step on the same day belongs to it. */
const SAME_DAY_KM = 50;
/** Without a matching day, only a step this close counts (same place, another visit). */
const ANY_DAY_KM = 2;

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * The step a photo most likely belongs to, from its EXIF date and GPS:
 * 1. nearest step on the same day (within 50 km),
 * 2. otherwise the step that day the photo was taken after (or the day's first step),
 * 3. otherwise a step at the very same place on another day (within 2 km),
 * else null, and the photo is added to the trip without a step.
 */
export function suggestStep(meta: PhotoMeta, steps: readonly Step[]): Step | null {
  const sorted = [...steps].sort((a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt));
  const sameDay = meta.takenAt
    ? sorted.filter((step) => toISODate(new Date(step.arrivedAt)) === toISODate(meta.takenAt!))
    : [];

  if (meta.location && sameDay.length > 0) {
    const nearest = nearestWithin(meta.location, sameDay, SAME_DAY_KM);
    if (nearest) return nearest;
  }
  if (meta.takenAt && sameDay.length > 0) {
    const taken = meta.takenAt.getTime();
    const before = sameDay.filter((step) => Date.parse(step.arrivedAt) <= taken);
    return before[before.length - 1] ?? sameDay[0]!;
  }
  if (meta.location) return nearestWithin(meta.location, sorted, ANY_DAY_KM);
  return null;
}

function nearestWithin(point: LatLng, steps: readonly Step[], maxKm: number): Step | null {
  let best: Step | null = null;
  let bestKm = maxKm;
  for (const step of steps) {
    const km = distanceKm(point, step);
    if (km <= bestKm) {
      best = step;
      bestKm = km;
    }
  }
  return best;
}
