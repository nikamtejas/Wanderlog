import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { useTripChanges } from '../groups/realtime';
import { parseEwkbPoint } from '../steps/geo';
import { getMyShare, isLiveSupported, startSharing, stopSharing } from './share';
import type { LiveDuration, LiveLocation } from './types';

/** A trip has at most MAX_MEMBERS (50) shares, one per member. */
const MAX_SHARES = 50;

export const liveKeys = {
  all: ['live'] as const,
  mine: () => [...liveKeys.all, 'mine'] as const,
  trip: (tripId: string) => [...liveKeys.all, 'trip', tripId] as const,
};

async function fetchTripLocations(tripId: string): Promise<LiveLocation[]> {
  // RLS returns only active shares of members, outside their hidden zones (and my own row).
  const { data, error } = await supabase
    .from('live_locations')
    .select('user_id, location, accuracy_m, recorded_at, expires_at')
    .eq('trip_id', tripId)
    .gt('expires_at', new Date().toISOString())
    .not('location', 'is', null)
    .limit(MAX_SHARES);
  if (error) throw error;
  return data.flatMap((row) =>
    row.location && row.recorded_at
      ? [
          {
            ...parseEwkbPoint(row.location as string),
            userId: row.user_id,
            accuracy: row.accuracy_m,
            recordedAt: row.recorded_at,
            expiresAt: row.expires_at,
          },
        ]
      : [],
  );
}

/** Members sharing live on this trip, kept fresh by Realtime while the screen is open. */
export function useTripLiveLocations(tripId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  useTripChanges(tripId, 'live_locations', () => {
    void queryClient.invalidateQueries({ queryKey: liveKeys.trip(tripId) });
  });
  return useQuery({
    queryKey: liveKeys.trip(tripId),
    queryFn: () => fetchTripLocations(tripId),
    enabled,
    // Also drops shares that expired or went into a hidden zone (Realtime sends nothing then).
    refetchInterval: 60_000,
  });
}

export function useMyLiveShare() {
  return useQuery({
    queryKey: liveKeys.mine(),
    queryFn: getMyShare,
    enabled: isLiveSupported,
    refetchInterval: 60_000,
  });
}

export function useStartLiveShare() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tripId, duration }: { tripId: string; duration: LiveDuration }) =>
      startSharing(tripId, duration),
    onSettled: () => queryClient.invalidateQueries({ queryKey: liveKeys.all }),
  });
}

export function useStopLiveShare() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: stopSharing,
    onSettled: () => queryClient.invalidateQueries({ queryKey: liveKeys.all }),
  });
}
