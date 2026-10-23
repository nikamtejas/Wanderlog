import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import { socialKeys } from '../social/api';
import { toPerson } from '../social/people';
import { stepKeys } from '../steps/api';
import { parseEwkbPoint } from '../steps/geo';
import { tripKeys } from '../trips/api';
import type { Footprint, Profile, ProfileInput, ProfileTrip } from './types';
import { toProfileColumns } from './validation';

// Everything here reads as the viewer: RLS on trips and the shared_* views decide what another
// person's profile shows (visibility, private accounts, delayed sharing, hidden zones, blurring).

const PAGE_SIZE = 20;
/** Upper limits so a lifetime of travel can't load unbounded rows (same as the world map). */
const FOOTPRINT_STEP_LIMIT = 5000;
const FOOTPRINT_TRIP_LIMIT = 1000;

const profileColumns = 'id, username, display_name, avatar_url, is_private, bio, created_at';

export const profileKeys = {
  all: ['profiles'] as const,
  detail: (userId: string) => [...profileKeys.all, 'detail', userId] as const,
  // Under the steps and trips prefixes, so step and trip edits refresh them.
  footprint: (userId: string) => [...stepKeys.all, 'footprint', userId] as const,
  trips: (userId: string) => [...tripKeys.all, 'profile', userId] as const,
};

export function useProfile(userId: string) {
  return useQuery({
    queryKey: profileKeys.detail(userId),
    enabled: userId.length > 0,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(profileColumns)
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      return data ? { ...toPerson(data), bio: data.bio, createdAt: data.created_at } : null;
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const myId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async (input: ProfileInput) => {
      const { error } = await supabase
        .from('profiles')
        .update(toProfileColumns(input))
        .eq('id', myId!);
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: profileKeys.all }),
        // Name and avatar also show in follower lists and search.
        queryClient.invalidateQueries({ queryKey: socialKeys.all }),
      ]),
  });
}

/** Their trips and the places they've been, for the stats row and the world map. */
export function useFootprint(userId: string) {
  return useQuery({
    queryKey: profileKeys.footprint(userId),
    enabled: userId.length > 0,
    queryFn: async (): Promise<Footprint> => {
      const [trips, steps] = await Promise.all([
        supabase
          .from('trips')
          .select('id, start_date, end_date')
          .eq('owner_id', userId)
          .limit(FOOTPRINT_TRIP_LIMIT),
        supabase
          .from('shared_steps')
          .select('id, trip_id, location, country_code, arrived_at')
          .eq('author_id', userId)
          .order('arrived_at', { ascending: true })
          .limit(FOOTPRINT_STEP_LIMIT),
      ]);
      if (trips.error) throw trips.error;
      if (steps.error) throw steps.error;
      return {
        trips: trips.data,
        steps: steps.data.flatMap((row) =>
          row.id && row.trip_id && row.arrived_at
            ? [
                {
                  ...(row.location
                    ? parseEwkbPoint(row.location as string)
                    : { lat: null, lng: null }),
                  id: row.id,
                  tripId: row.trip_id,
                  countryCode: row.country_code,
                  arrivedAt: row.arrived_at,
                },
              ]
            : [],
        ),
      };
    },
  });
}

/** First photo of each trip that I may see, one small query per trip (run in parallel). */
async function fetchCovers(tripIds: string[]): Promise<Map<string, ProfileTrip['cover']>> {
  const results = await Promise.all(
    tripIds.map((tripId) =>
      supabase
        .from('shared_media')
        .select('id, object_key')
        .eq('trip_id', tripId)
        .eq('kind', 'photo')
        .not('object_key', 'is', null)
        .order('taken_at', { ascending: true, nullsFirst: false })
        .limit(1)
        .maybeSingle(),
    ),
  );
  const covers = new Map<string, ProfileTrip['cover']>();
  results.forEach(({ data }, index) => {
    // A failed cover just shows the placeholder tile.
    covers.set(
      tripIds[index]!,
      data?.id && data.object_key ? { id: data.id, objectKey: data.object_key } : null,
    );
  });
  return covers;
}

/** Their trips I may see, newest first, with a cover photo each. */
export function useProfileTrips(userId: string) {
  return useInfiniteQuery({
    queryKey: profileKeys.trips(userId),
    enabled: userId.length > 0,
    initialPageParam: 0,
    getNextPageParam: (lastPage: ProfileTrip[], allPages: ProfileTrip[][]) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
    queryFn: async ({ pageParam }): Promise<ProfileTrip[]> => {
      const from = pageParam * PAGE_SIZE;
      const { data, error } = await supabase
        .from('trips')
        .select('id, title, start_date, end_date, visibility')
        .eq('owner_id', userId)
        .order('start_date', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      const covers = await fetchCovers(data.map((trip) => trip.id));
      return data.map((trip) => ({
        id: trip.id,
        title: trip.title,
        startDate: trip.start_date,
        endDate: trip.end_date,
        visibility: trip.visibility,
        cover: covers.get(trip.id) ?? null,
      }));
    },
  });
}
