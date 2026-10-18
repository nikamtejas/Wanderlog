import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { stepKeys, toStep } from '../steps/api';
import { parseEwkbPoint } from '../steps/geo';
import type { Step } from '../steps/types';

/**
 * Upper limits so a huge trip can't load unbounded rows. A trip with more steps than
 * this shows the first ones; background tracking (T-4.1) will need server-side
 * simplification instead.
 */
const TRIP_MAP_LIMIT = 1000;
const WORLD_MAP_LIMIT = 5000;

/** Every step of one trip, for the trip map. Shares the steps cache prefix so edits refresh it. */
export function useTripMapSteps(tripId: string) {
  return useQuery({
    queryKey: [...stepKeys.byTrip(tripId), 'map'],
    queryFn: async (): Promise<Step[]> => {
      const { data, error } = await supabase
        .from('steps')
        .select('*')
        .eq('trip_id', tripId)
        .order('arrived_at', { ascending: true })
        .limit(TRIP_MAP_LIMIT);
      if (error) throw error;
      return data.map(toStep);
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
