import { strings } from '@/lib/strings';

import type { Step } from '../steps/types';
import type { TripMapData } from './geojson';

// Photo pins on the trip map: each step shows its first photo in a ring of the day's color,
// a number badge, and its name underneath once you zoom in.

/** Above this many steps the map keeps light dots (native views per step get slow). */
export const MAX_PHOTO_PINS = 80;
/** Names show from this zoom (about a region), or always on small trips. */
export const LABEL_ZOOM = 9;
export const ALWAYS_LABEL_UP_TO = 8;

export type StepCover = { id: string; objectKey: string };

export type StepPin = {
  id: string;
  number: number;
  day: number;
  color: string;
  label: string;
  lngLat: [number, number];
  cover: StepCover | null;
};

/**
 * The first photo of each step from rows already sorted oldest first (taken_at, then
 * created_at). Rows without a step or a file are skipped.
 */
export function firstPhotoByStep(
  rows: readonly { id: string; step_id: string | null; object_key: string | null }[],
): Record<string, StepCover> {
  // A plain object (not a Map) so the persisted query cache can store it.
  const covers: Record<string, StepCover> = {};
  for (const row of rows) {
    if (!row.step_id || !row.object_key || covers[row.step_id]) continue;
    covers[row.step_id] = { id: row.id, objectKey: row.object_key };
  }
  return covers;
}

/** What the pin says: the step's title, else its place, else "Step 3". */
export function pinLabel(step: Pick<Step, 'title' | 'placeName'>, number: number): string {
  return step.title?.trim() || step.placeName?.trim() || strings.steps.stepNumber(number);
}

/** One pin per numbered point, in route order, with its name and cover photo. */
export function buildStepPins(
  points: TripMapData['points'],
  steps: readonly Step[],
  covers: Readonly<Record<string, StepCover>>,
): StepPin[] {
  const byId = new Map(steps.map((step) => [step.id, step]));
  return points.features.flatMap((feature) => {
    const step = byId.get(feature.properties.id);
    if (!step) return [];
    const [lng, lat] = feature.geometry.coordinates;
    return [
      {
        id: step.id,
        number: feature.properties.number,
        day: feature.properties.day,
        color: feature.properties.color,
        label: pinLabel(step, feature.properties.number),
        lngLat: [lng ?? step.lng, lat ?? step.lat],
        cover: covers[step.id] ?? null,
      },
    ];
  });
}

export const fitsPhotoPins = (stepCount: number) => stepCount <= MAX_PHOTO_PINS;

/** Names would pile up when zoomed out, so they appear once there's room (or on small trips). */
export const showPinLabels = (zoom: number, pinCount: number) =>
  pinCount <= ALWAYS_LABEL_UP_TO || zoom >= LABEL_ZOOM;
