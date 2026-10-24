import { supabase } from '@/lib/supabase';

import { toEwkt } from '../steps/geo';
import { deletePoints, markSynced, pruneSynced, unsyncedPoints, type QueuedPoint } from './store';

const BATCH_SIZE = 500;
/** Keep uploaded points on the phone this long, for stop suggestions. */
const KEEP_SYNCED_MS = 14 * 24 * 60 * 60_000;
/** The server will never accept these: not my trip (any more), or the trip is gone. */
const REJECTED_CODES = new Set(['42501', '23503']);

const toRow = (point: QueuedPoint) => ({
  trip_id: point.tripId,
  location: toEwkt(point),
  recorded_at: new Date(point.recordedAt).toISOString(),
  accuracy_m: point.accuracy,
  altitude_m: point.altitude,
});

let running: Promise<number> | null = null;

/**
 * Uploads queued points in batches. Safe to call often and from the background
 * task: calls share one run, and a retried batch is ignored by the server's
 * unique (trip, user, time) key. Returns how many points were uploaded.
 */
export function syncPoints(): Promise<number> {
  running ??= upload().finally(() => {
    running = null;
  });
  return running;
}

async function upload(): Promise<number> {
  // Signed out: keep the points until someone signs in again.
  const { data } = await supabase.auth.getSession();
  if (!data.session) return 0;

  let uploaded = 0;
  for (;;) {
    const batch = await unsyncedPoints(BATCH_SIZE);
    if (batch.length === 0) break;

    const ids = batch.map((point) => point.id);
    const { error } = await supabase.from('route_points').upsert(batch.map(toRow), {
      onConflict: 'trip_id,user_id,recorded_at',
      ignoreDuplicates: true,
    });
    if (error && REJECTED_CODES.has(error.code)) {
      await deletePoints(ids);
      continue;
    }
    if (error) throw error;

    await markSynced(ids);
    uploaded += batch.length;
    if (batch.length < BATCH_SIZE) break;
  }
  await pruneSynced(Date.now() - KEEP_SYNCED_MS);
  return uploaded;
}
