import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import type { MediaItem } from '../media/types';
import type { MilestoneId } from './milestones';
import { todayISO, type WrappedTrip } from './wrapped';

// Memories: "On this day" (on_this_day migration), Trip Wrapped data and which milestones I've
// already celebrated (remembered on this device only).

export const memoryKeys = {
  all: ['memories'] as const,
  onThisDay: (date: string) => [...memoryKeys.all, 'on-this-day', date] as const,
  trips: () => [...memoryKeys.all, 'trips'] as const,
  photos: (year: number) => [...memoryKeys.all, 'photos', year] as const,
};

export type Memory = {
  stepId: string;
  tripId: string;
  tripTitle: string;
  title: string | null;
  placeName: string | null;
  arrivedAt: string;
  yearsAgo: number;
  photo: { id: string; objectKey: string } | null;
};

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/** My steps from today's date in earlier years, newest year first. */
export function useOnThisDay() {
  const myId = useAuth().session?.user.id;
  const today = todayISO();
  return useQuery({
    queryKey: memoryKeys.onThisDay(today),
    enabled: !!myId,
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<Memory[]> => {
      const { data, error } = await supabase.rpc('on_this_day', {
        p_date: today,
        p_time_zone: timeZone(),
        p_limit: 10,
      });
      if (error) throw error;
      return data.map((row) => ({
        stepId: row.step_id,
        tripId: row.trip_id,
        tripTitle: row.trip_title,
        title: row.title,
        placeName: row.place_name,
        arrivedAt: row.arrived_at,
        yearsAgo: row.years_ago,
        photo:
          row.photo_id && row.photo_object_key
            ? { id: row.photo_id, objectKey: row.photo_object_key }
            : null,
      }));
    },
  });
}

/** My own trips with titles, for Trip Wrapped. */
export function useMyTrips() {
  const myId = useAuth().session?.user.id;
  return useQuery({
    queryKey: memoryKeys.trips(),
    enabled: !!myId,
    queryFn: async (): Promise<WrappedTrip[]> => {
      const { data, error } = await supabase
        .from('trips')
        .select('id, title, start_date, end_date')
        .eq('owner_id', myId!)
        .order('start_date', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

/** Up to 60 of my photos from a year, to pick the Wrapped highlights from. */
export function useYearPhotos(year: number) {
  const myId = useAuth().session?.user.id;
  return useQuery({
    queryKey: memoryKeys.photos(year),
    enabled: !!myId,
    queryFn: async (): Promise<Pick<MediaItem, 'id' | 'objectKey' | 'caption'>[]> => {
      const { data, error } = await supabase
        .from('media')
        .select('id, object_key, caption')
        .eq('owner_id', myId!)
        .eq('kind', 'photo')
        .not('object_key', 'is', null)
        .gte('taken_at', new Date(year, 0, 1).toISOString())
        .lt('taken_at', new Date(year + 1, 0, 1).toISOString())
        .order('taken_at', { ascending: true })
        .limit(60);
      if (error) throw error;
      return data.map((row) => ({ id: row.id, objectKey: row.object_key, caption: row.caption }));
    },
  });
}

const seenKey = (userId: string) => `wanderlog.milestones.v1:${userId}`;

/** Milestones already celebrated on this device; null the very first time. */
export async function loadSeenMilestones(userId: string): Promise<MilestoneId[] | null> {
  try {
    const saved = await AsyncStorage.getItem(seenKey(userId));
    return saved ? (JSON.parse(saved) as MilestoneId[]) : null;
  } catch {
    return [];
  }
}

export async function saveSeenMilestones(userId: string, ids: readonly MilestoneId[]) {
  await AsyncStorage.setItem(seenKey(userId), JSON.stringify(ids)).catch(() => undefined);
}
