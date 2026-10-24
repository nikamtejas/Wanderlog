import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { mediaKeys } from '../media/api';
import { stepKeys } from '../steps/api';
import { parseEwkbPoint } from '../steps/geo';
import { fromSharedStep } from '../steps/shared';
import type { Step } from '../steps/types';
import { firstPhotoByStep, MAX_PHOTO_PINS, type StepCover } from './pins';

/**
 * Upper limits so a huge trip can't load unbounded rows. A trip with more steps than
 * this shows the first ones; background tracking (T-4.1) will need server-side
 * simplification instead.
 */
const TRIP_MAP_LIMIT = 1000;
const WORLD_MAP_LIMIT = 5000;
/** Enough photo rows to find a first photo for every pinned step on a busy trip. */
const COVER_ROW_LIMIT = MAX_PHOTO_PINS * 12;

/**
 * Every step of one trip I may see, for the trip map (shared_steps, so followers and group
 * members get it too, with places blurred as shared). Shares the steps cache prefix so edits
 * refresh it.
 */
export function useTripMapSteps(tripId: string) {
  return useQuery({
    queryKey: [...stepKeys.byTrip(tripId), 'map'],
    queryFn: async (): Promise<Step[]> => {
      const { data, error } = await supabase
        .from('shared_steps')
        .select('*')
        .eq('trip_id', tripId)
        // A step shared with its place hidden can't be drawn.
        .not('location', 'is', null)
        .order('arrived_at', { ascending: true })
        .limit(TRIP_MAP_LIMIT);
      if (error) throw error;
      return data.flatMap((row) => fromSharedStep(row) ?? []);
    },
  });
}

/**
 * The first photo of each step for the photo pins. Read through shared_media, so a viewer
 * only gets photos the trip's and the step's privacy let them see.
 */
export function useStepCovers(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...mediaKeys.byTrip(tripId), 'step-covers'],
    enabled,
    queryFn: async (): Promise<Record<string, StepCover>> => {
      const { data, error } = await supabase
        .from('shared_media')
        .select('id, step_id, object_key')
        .eq('trip_id', tripId)
        .eq('kind', 'photo')
        .not('step_id', 'is', null)
        .not('object_key', 'is', null)
        .order('taken_at', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true })
        .limit(COVER_ROW_LIMIT);
      if (error) throw error;
      return firstPhotoByStep(
        data.flatMap((row) =>
          row.id ? [{ id: row.id, step_id: row.step_id, object_key: row.object_key }] : [],
        ),
      );
    },
  });
}

export type WorldStep = Pick<Step, 'id' | 'tripId' | 'lat' | 'lng' | 'countryCode'> & {
  tripTitle: string;
  placeName: string | null;
};

/** Light rows for the world map: where, which trip, which country. */
export function useWorldMapSteps() {
  return useQuery({
    queryKey: stepKeys.world(),
    queryFn: async (): Promise<WorldStep[]> => {
      const { data: auth } = await supabase.auth.getSession();
      const userId = auth.session?.user.id;
      if (!userId) return [];
      const { data, error } = await supabase
        .from('steps')
        .select('id, trip_id, location, country_code, place_name, trips(title)')
        // RLS is owner-only today, but followers and group members will read steps
        // later (T-2.2, T-3.x); this map is "where I've been".
        .eq('author_id', userId)
        .order('arrived_at', { ascending: false })
        .limit(WORLD_MAP_LIMIT);
      if (error) throw error;
      return data.map((row) => ({
        ...parseEwkbPoint(row.location as string),
        id: row.id,
        tripId: row.trip_id,
        countryCode: row.country_code,
        placeName: row.place_name,
        tripTitle: row.trips?.title ?? '',
      }));
    },
  });
}
