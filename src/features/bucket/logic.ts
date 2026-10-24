import type { Feature, FeatureCollection, Point } from 'geojson';

import type { BucketItem } from './types';

// Pure helpers for the bucket list screen and its map.

export function bucketCounts(items: readonly Pick<BucketItem, 'doneAt'>[]) {
  const done = items.filter((item) => item.doneAt).length;
  return { toDo: items.length - done, done };
}

export type BucketFeatureProps = { id: string; done: boolean };

export function bucketGeoJSON(
  items: readonly Pick<BucketItem, 'id' | 'location' | 'doneAt'>[],
): FeatureCollection<Point, BucketFeatureProps> {
  return {
    type: 'FeatureCollection',
    features: items.flatMap((item): Feature<Point, BucketFeatureProps>[] =>
      item.location
        ? [
            {
              type: 'Feature',
              id: item.id,
              geometry: { type: 'Point', coordinates: [item.location.lng, item.location.lat] },
              properties: { id: item.id, done: !!item.doneAt },
            },
          ]
        : [],
    ),
  };
}

/**
 * [west, south, east, north] around the places, or null without any. A single place gets a
 * few degrees around it so the map doesn't zoom to street level.
 */
export function bucketBounds(
  items: readonly Pick<BucketItem, 'location'>[],
): [number, number, number, number] | null {
  const points = items.flatMap((item) => (item.location ? [item.location] : []));
  if (points.length === 0) return null;
  const lngs = points.map((p) => p.lng);
  const lats = points.map((p) => p.lat);
  const pad = points.length === 1 ? 3 : 0;
  return [
    Math.max(-180, Math.min(...lngs) - pad),
    Math.max(-85, Math.min(...lats) - pad),
    Math.min(180, Math.max(...lngs) + pad),
    Math.min(85, Math.max(...lats) + pad),
  ];
}
