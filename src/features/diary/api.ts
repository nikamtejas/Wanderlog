import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import {
  assertEditWins,
  offlineMutation,
  rememberOwnWrite,
  reportSyncIssue,
} from '../offline/sync';
import { stepKeys, toStep } from '../steps/api';
import type { Step } from '../steps/types';
import { toISODate } from '../trips/dates';
import { diaryText } from './blocks';
import { isSuperseded, type SaveDiaryVars } from './queued';
import { fetchDayWeather, type DayWeather } from './weather';

export const diaryKeys = {
  all: ['diary'] as const,
  /** My entries for a trip, by date. */
  entries: (tripId: string) => [...diaryKeys.all, 'entries', tripId] as const,
  weather: (lat: number, lng: number, date: string) =>
    [...diaryKeys.all, 'weather', lat.toFixed(2), lng.toFixed(2), date] as const,
};

export const diaryMutationKeys = { save: [...diaryKeys.all, 'save'] as const };

/** The steps of one day. Keyed under the trip's steps so step changes refresh it too. */
const dayStepsKey = (tripId: string, date: string) =>
  [...stepKeys.byTrip(tripId), 'day', date] as const;

/** My entry for one day; `updatedAt` is the server version, null until it syncs. */
export type DiaryEntry = { body: string; updatedAt: string | null };
/** date → entry. A plain object so it can be saved for offline use. */
export type DiaryEntries = Record<string, DiaryEntry>;

/** Just the words (no photo markers), by date, for the timeline. */
export const diaryBodies = (entries: DiaryEntries | undefined): ReadonlyMap<string, string> =>
  new Map(Object.entries(entries ?? {}).map(([date, entry]) => [date, diaryText(entry.body)]));

async function fetchEntries(tripId: string): Promise<DiaryEntries> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return {};
  // A trip has at most one entry per day per author, so this is bounded by its length.
  const { data, error } = await supabase
    .from('diary_entries')
    .select('body, updated_at, trip_days!inner(date)')
    .eq('trip_id', tripId)
    .eq('author_id', userId);
  if (error) throw error;
  return Object.fromEntries(
    data.map((row) => [row.trip_days.date, { body: row.body, updatedAt: row.updated_at }]),
  );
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

/**
 * Saving my entry for one day is queued like other offline writes. This id only
 * names the entry (trip + day) so the UI can tell it hasn't synced yet.
 */
export const diaryEntryId = (tripId: string, date: string) => `diary:${tripId}:${date}`;

/** Called once at start-up, before the saved cache is restored (see setupOfflineMutations). */
export function registerDiaryMutations(queryClient: QueryClient) {
  queryClient.setMutationDefaults<void, Error, SaveDiaryVars>(diaryMutationKeys.save, {
    ...offlineMutation,
    mutationFn: async (vars) => {
      if (isSuperseded(queryClient.getMutationCache().getAll(), vars)) return;
      const { id, tripId, date, body, ...edit } = vars;
      const { data: dayId, error: dayError } = await supabase.rpc('ensure_trip_day', {
        p_trip_id: tripId,
        p_date: date,
      });
      if (dayError) throw dayError;

      const { data: current, error: readError } = await supabase
        .from('diary_entries')
        .select('updated_at')
        .eq('trip_day_id', dayId)
        .eq('author_id', (await supabase.auth.getSession()).data.session?.user.id ?? '')
        .maybeSingle();
      if (readError) throw readError;
      // No entry yet: nothing to overwrite, the upsert creates it.
      if (current) await assertEditWins(id, current, edit);

      const { data, error } = await supabase
        .from('diary_entries')
        .upsert(
          { trip_id: tripId, trip_day_id: dayId, body },
          { onConflict: 'trip_day_id,author_id' },
        )
        .select('updated_at')
        .single();
      if (error) throw error;
      await rememberOwnWrite(id, data.updated_at);
    },
    // Show the text right away; the server version arrives with the refetch.
    onMutate: ({ tripId, date, body }) => {
      queryClient.setQueryData<DiaryEntries>(diaryKeys.entries(tripId), (entries) => ({
        ...entries,
        [date]: { body, updatedAt: entries?.[date]?.updatedAt ?? null },
      }));
    },
    onError: (error) => reportSyncIssue(error),
    onSettled: (_data, _error, { tripId }) =>
      queryClient.invalidateQueries({ queryKey: diaryKeys.entries(tripId) }),
  });
}

/** The code lives in registerDiaryMutations; the hook only names the queue entry. */
export const useSaveDiaryEntry = () =>
  useMutation<void, Error, SaveDiaryVars>({ mutationKey: diaryMutationKeys.save });
