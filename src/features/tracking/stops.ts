import { distanceKm } from '../media/suggest';
import type { LatLng } from '../steps/geo';
import type { Step } from '../steps/types';
import type { Stop, TrackPoint } from './types';

/** Staying within this distance counts as being in one place. */
export const STOP_RADIUS_KM = 0.2;
/** Staying this long is a stop worth suggesting. */
export const MIN_STOP_MS = 30 * 60_000;
/** A step this close to a stop, around the same time, already covers it. */
const STEP_NEAR_KM = 0.5;
const STEP_WINDOW_MS = 60 * 60_000;

function centroid(points: readonly LatLng[]): LatLng {
  const sum = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), {
    lat: 0,
    lng: 0,
  });
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}

/**
 * Finds stays of 30+ minutes in a track sorted by time. The phone only reports
 * movement (distance filter), so a stay often shows up as one point followed by a
 * long silence: a stay lasts until the first point outside the radius, or until
 * `until` (now, while tracking) for the last one.
 */
export function detectStops(points: readonly TrackPoint[], until: number): Stop[] {
  const stops: Stop[] = [];
  let cluster: TrackPoint[] = [];

  const close = (leftAt: number) => {
    const first = cluster[0];
    if (first && leftAt - first.recordedAt >= MIN_STOP_MS) {
      stops.push({ ...centroid(cluster), arrivedAt: first.recordedAt, leftAt });
    }
  };

  for (const point of points) {
    if (cluster.length > 0 && distanceKm(centroid(cluster), point) > STOP_RADIUS_KM) {
      close(point.recordedAt);
      cluster = [];
    }
    cluster.push(point);
  }
  close(Math.max(until, cluster.at(-1)?.recordedAt ?? 0));
  return stops;
}

/** Stable id for a stop, used to remember dismissed suggestions. */
export const stopKey = (stop: Stop) => String(stop.arrivedAt);

/** Stops not yet covered by a step and not dismissed, newest first. */
export function suggestStops(
  stops: readonly Stop[],
  steps: readonly Step[],
  dismissed: ReadonlySet<string>,
): Stop[] {
  return stops
    .filter((stop) => !dismissed.has(stopKey(stop)))
    .filter(
      (stop) =>
        !steps.some((step) => {
          const at = Date.parse(step.arrivedAt);
          return (
            at >= stop.arrivedAt - STEP_WINDOW_MS &&
            at <= stop.leftAt + STEP_WINDOW_MS &&
            distanceKm(step, stop) <= STEP_NEAR_KM
          );
        }),
    )
    .sort((a, b) => b.arrivedAt - a.arrivedAt);
}
