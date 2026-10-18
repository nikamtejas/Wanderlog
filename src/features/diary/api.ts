import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { stepKeys, toStep } from '../steps/api';
import type { Step } from '../steps/types';
import { toISODate } from '../trips/dates';
import { fetchDayWeather, type DayWeather } from './weather';

export const diaryKeys = {
  all: ['diary'] as const,
  /** My entries for a trip, by date. */
  entries: (tripId: string) => [...diaryKeys.all, 'entries', tripId] as const,
  weather: (lat: number, lng: number, date: string) =>
    [...diaryKeys.all, 'weather', lat.toFixed(2), lng.toFixed(2), date] as const,
};

/** The steps of one day. Keyed under the trip's steps so step changes refresh it too. */
const dayStepsKey = (tripId: string, date: string) =>
  [...stepKeys.byTrip(tripId), 'day', date] as const;

export type DiaryEntries = Map<string, string>; // date → text

async function fetchEntries(tripId: string): Promise<DiaryEntries> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return new Map();
  // A trip has at most one entry per day per author, so this is bounded by its length.
  const { data, error } = await supabase
    .from('diary_entries')
    .select('body, trip_days!inner(date)')
    .eq('trip_id', tripId)
    .eq('author_id', userId);
  if (error) throw error;
  return new Map(data.map((row) => [row.trip_days.date, row.body]));
}

export function useDiaryEntries(tripId: string) {
  return useQuery({
    queryKey: diaryKeys.entries(tripId),
    queryFn: () => fetchEntries(tripId),
    enabled: tripId.length > 0,
  });
}

/** Steps reached on `date` (local calendar day), earliest first. */
async function fetchDaySteps(tripId: string, date: string): Promise<Step[]> {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  const { data, error } = await supabase
    .from('steps')
    .select('*')
    .eq('trip_id', tripId)
    .gte('arrived_at', start.toISOString())
    .lt('arrived_at', end.toISOString())
    .order('arrived_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  return data.map(toStep).filter((step) => toISODate(new Date(step.arrivedAt)) === date);
}

export function useDaySteps(tripId: string, date: string) {
  return useQuery({
    queryKey: dayStepsKey(tripId, date),
    queryFn: () => fetchDaySteps(tripId, date),
  });
}

/** Weather where the day's first step was. Off when there is no step yet. */
export function useDayWeather(place: { lat: number; lng: number } | undefined, date: string) {
  return useQuery<DayWeather | null>({
    queryKey: place ? diaryKeys.weather(place.lat, place.lng, date) : [...diaryKeys.all, 'none'],
    queryFn: () =>
      place ? fetchDayWeather(place.lat, place.lng, date, toISODate(new Date())) : null,
    enabled: !!place,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}

/** Creates or updates my entry for one day (and the day itself if it doesn't exist yet). */
export function useSaveDiaryEntry(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ date, body }: { date: string; body: string }) => {
      const { data: dayId, error: dayError } = await supabase.rpc('ensure_trip_day', {
        p_trip_id: tripId,
        p_date: date,
      });
      if (dayError) throw dayError;
      const { error } = await supabase
        .from('diary_entries')
        .upsert(
          { trip_id: tripId, trip_day_id: dayId, body },
          { onConflict: 'trip_day_id,author_id' },
        );
      if (error) throw error;
    },
    onSuccess: (_data, { date, body }) => {
      queryClient.setQueryData<DiaryEntries>(diaryKeys.entries(tripId), (entries) =>
        new Map(entries).set(date, body),
      );
    },
  });
}
