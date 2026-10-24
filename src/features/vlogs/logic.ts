import type { Database } from '@/types/database';

import type { MediaItem } from '../media/types';

type SharedMediaRow = Database['public']['Views']['shared_media']['Row'];

export function toVlog(row: SharedMediaRow): MediaItem {
  return {
    id: row.id ?? '',
    tripId: row.trip_id ?? '',
    stepId: row.step_id,
    ownerId: row.owner_id ?? '',
    kind: 'video',
    bucket: row.bucket ?? 'private',
    objectKey: row.object_key,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    durationS: row.duration_s,
    takenAt: row.taken_at,
    caption: row.caption,
    externalUrl: row.external_url,
    createdAt: row.created_at ?? '',
  };
}

/** The local calendar day as a time range, like the diary uses for steps. */
export function dayRange(date: string): { from: string; to: string } {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString() };
}
