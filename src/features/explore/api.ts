import { useInfiniteQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { EXPLORE_PAGE_SIZE, nextExploreOffset, toExploreTrip } from './logic';
import type { ExploreSort, ExploreTrip } from './types';

// Explore: everyone's public trips ranked by likes (explore migration). The database decides
// what counts, so private steps, hidden zones and blocked people never reach the app.

/** Rankings move slowly; refetch at most every few minutes unless pulled. */
const EXPLORE_STALE_MS = 5 * 60 * 1000;

export const exploreKeys = {
  all: ['explore'] as const,
  list: (sort: ExploreSort) => [...exploreKeys.all, sort] as const,
};

export function useExploreTrips(sort: ExploreSort) {
  return useInfiniteQuery({
    queryKey: exploreKeys.list(sort),
    initialPageParam: 0,
    getNextPageParam: (lastPage: ExploreTrip[], allPages) =>
      nextExploreOffset(lastPage, allPages.flat().length),
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('explore_trips', {
        p_sort: sort,
        p_offset: pageParam,
        p_limit: EXPLORE_PAGE_SIZE,
      });
      if (error) throw error;
      return data.map(toExploreTrip);
    },
    staleTime: EXPLORE_STALE_MS,
  });
}
