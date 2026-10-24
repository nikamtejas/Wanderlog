import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { nominatim } from '../steps/nominatim';
import type { Step } from '../steps/types';
import { detectStops, suggestStops } from './stops';
import { dismissStop, readDismissedStops, recentTripPoints } from './store';
import { syncPoints } from './sync';
import { getTrackingStatus, isTrackingSupported, startTracking, stopTracking } from './tracking';
import type { Stop, TrackingMode } from './types';

/** Enough for several days of normal tracking; older stops are long since handled. */
const STOP_POINTS_LIMIT = 5000;

export const trackingKeys = {
  all: ['tracking'] as const,
  status: () => [...trackingKeys.all, 'status'] as const,
  stops: (tripId: string) => [...trackingKeys.all, 'stops', tripId] as const,
  stopPlace: (stop: Stop) => [...trackingKeys.all, 'place', stop.lat, stop.lng] as const,
};

export function useTrackingStatus() {
  return useQuery({
    queryKey: trackingKeys.status(),
    queryFn: getTrackingStatus,
    enabled: isTrackingSupported,
    // The background task adds points while the screen is open.
    refetchInterval: 60_000,
  });
}

function useInvalidateTracking() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: trackingKeys.all });
}

export function useStartTracking() {
  const invalidate = useInvalidateTracking();
  return useMutation({
    mutationFn: ({ tripId, mode }: { tripId: string; mode: TrackingMode }) =>
      startTracking(tripId, mode),
    onSettled: invalidate,
  });
}

export function useStopTracking() {
  const invalidate = useInvalidateTracking();
  return useMutation({ mutationFn: stopTracking, onSettled: invalidate });
}

export function useSyncTrack() {
  const invalidate = useInvalidateTracking();
  return useMutation({ mutationFn: syncPoints, onSettled: invalidate });
}

/** Places this trip's track stayed 30+ minutes that have no step yet. */
export function useStopSuggestions(tripId: string, steps: readonly Step[], live: boolean) {
  return useQuery({
    queryKey: trackingKeys.stops(tripId),
    queryFn: async () => {
      const [points, dismissed] = await Promise.all([
        recentTripPoints(tripId, STOP_POINTS_LIMIT),
        readDismissedStops(tripId),
      ]);
      // While tracking, a silent phone means we're still at the last place.
      const until = live ? Date.now() : (points.at(-1)?.recordedAt ?? 0);
      return { stops: detectStops(points, until), dismissed };
    },
    enabled: isTrackingSupported,
    select: ({ stops, dismissed }) => suggestStops(stops, steps, dismissed),
    refetchInterval: live ? 60_000 : false,
  });
}

export function useDismissStop(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => dismissStop(tripId, key),
    onSettled: () => queryClient.invalidateQueries({ queryKey: trackingKeys.stops(tripId) }),
  });
}

/** The place name for a stop (Nominatim is rate-limited and cached). */
export function useStopPlace(stop: Stop) {
  return useQuery({
    queryKey: trackingKeys.stopPlace(stop),
    queryFn: () => nominatim.reverse(stop.lat, stop.lng),
    staleTime: Infinity,
    retry: false,
  });
}
