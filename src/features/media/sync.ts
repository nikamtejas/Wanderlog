import { supabase } from '@/lib/supabase';

/** Batches the r2-media function moves per call; it says when more are left. */
const MAX_ROUNDS = 10;

/**
 * Moves my photos to the right bucket after a privacy change (a trip or step made private,
 * or public). Runs in the background after the change is saved; photos leaving media-public
 * go first. Kept free of other feature imports so trips/steps can call it.
 */
export async function syncMediaBuckets(): Promise<void> {
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const { data, error } = await supabase.functions.invoke<{ moved: number; more: boolean }>(
      'r2-media',
      { body: { action: 'sync' } },
    );
    if (error) {
      console.warn('Media bucket sync failed', error);
      return;
    }
    if (!data?.more) return;
  }
}
