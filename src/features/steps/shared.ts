import type { Database } from '@/types/database';

import type { TripVisibility } from '../trips/types';
import { parseEwkbPoint } from './geo';
import type { Step } from './types';

// Steps as other people read them: through the shared_steps view, which applies visibility,
// delayed sharing, hidden zones and location blur. The steps table itself only lets each
// author read their own rows, so every screen that shows someone else's steps reads the view.

export type SharedStepRow = Database['public']['Views']['shared_steps']['Row'];

/**
 * A view row as a Step, or null when it can't be placed: the view's columns are all
 * nullable, and a step shared with its place hidden has no location at all.
 */
export function fromSharedStep(row: SharedStepRow): Step | null {
  if (!row.id || !row.trip_id || !row.arrived_at || !row.location) return null;
  return {
    ...parseEwkbPoint(row.location as string),
    id: row.id,
    tripId: row.trip_id,
    tripDayId: row.trip_day_id,
    authorId: row.author_id ?? undefined,
    title: row.title,
    story: row.story,
    placeName: row.place_name,
    countryCode: row.country_code,
    arrivedAt: row.arrived_at,
    visibility: row.visibility as TripVisibility | null,
  };
}

/**
 * The view has no updated_at; my own steps get it from the steps table so offline edits can
 * still detect conflicts. Steps without a known version are left as they are.
 */
export function withVersions(
  steps: readonly Step[],
  versions: readonly { id: string; updated_at: string }[],
): Step[] {
  const byId = new Map(versions.map((row) => [row.id, row.updated_at]));
  return steps.map((step) => {
    const updatedAt = byId.get(step.id);
    return updatedAt ? { ...step, updatedAt } : step;
  });
}

/** Someone else's step is read, not edited. Steps not yet synced are always mine. */
export const isMyStep = (step: Pick<Step, 'authorId'>, myId: string | undefined) =>
  !step.authorId || step.authorId === myId;
