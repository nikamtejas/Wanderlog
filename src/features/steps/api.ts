import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  appendToPages,
  findInPages,
  removeFromPages,
  tempId,
  updateInPages,
  type Pages,
} from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

import { syncMediaBuckets } from '../media/sync';
import { tripKeys } from '../trips/api';
import { toISODate } from '../trips/dates';
import type { TripVisibility } from '../trips/types';
import { parseEwkbPoint, toEwkt } from './geo';
import type { Step, StepInput } from './types';

const PAGE_SIZE = 50;

type StepRow = Database['public']['Tables']['steps']['Row'];

export const stepKeys = {
  all: ['steps'] as const,
  byTrip: (tripId: string) => [...stepKeys.all, 'trip', tripId] as const,
  detail: (id: string) => [...stepKeys.all, 'detail', id] as const,
  /** All my steps, for the world map. */
  world: () => [...stepKeys.all, 'world'] as const,
};

export function toStep(row: StepRow): Step {
  return {
    ...parseEwkbPoint(row.location as string),
    id: row.id,
    tripId: row.trip_id,
    tripDayId: row.trip_day_id,
    title: row.title,
    story: row.story,
    placeName: row.place_name,
    countryCode: row.country_code,
    arrivedAt: row.arrived_at,
    // V1 only writes these two (see TripVisibility).
    visibility: row.visibility as TripVisibility | null,
  };
}

/** What the optimistic row looks like before the server answers. */
function toOptimisticStep(id: string, input: StepInput, tripDayId: string | null): Step {
  return {
    id,
    tripId: input.tripId,
    tripDayId,
    lat: input.place.lat,
    lng: input.place.lng,
    title: input.title.trim() || null,
    story: input.story.trim() || null,
    placeName: input.place.name,
    countryCode: input.place.countryCode,
    arrivedAt: input.arrivedAt.toISOString(),
    visibility: input.visibility,
  };
}

async function toColumns(input: StepInput) {
  // The day is the local calendar date of arrival; the database numbers it from the trip start.
  const { data: tripDayId, error } = await supabase.rpc('ensure_trip_day', {
    p_trip_id: input.tripId,
    p_date: toISODate(input.arrivedAt),
  });
  if (error) throw error;

  return {
    trip_id: input.tripId,
    trip_day_id: tripDayId,
    title: input.title.trim() || null,
    story: input.story.trim() || null,
    location: toEwkt(input.place),
    place_name: input.place.name,
    country_code: input.place.countryCode,
    arrived_at: input.arrivedAt.toISOString(),
    visibility: input.visibility,
  };
}

async function fetchStepsPage(tripId: string, page: number): Promise<Step[]> {
  const from = page * PAGE_SIZE;
  const { data, error } = await supabase
    .from('steps')
    .select('*')
    .eq('trip_id', tripId)
    .order('arrived_at', { ascending: true })
    .order('id', { ascending: true })
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  return data.map(toStep);
}

async function fetchStep(id: string): Promise<Step | null> {
  const { data, error } = await supabase.from('steps').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toStep(data) : null;
}

export function useTripSteps(tripId: string) {
  return useInfiniteQuery({
    queryKey: stepKeys.byTrip(tripId),
    queryFn: ({ pageParam }) => fetchStepsPage(tripId, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
  });
}

export function useStep(id: string, tripId: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: stepKeys.detail(id),
    queryFn: () => fetchStep(id),
    placeholderData: () =>
      tripId
        ? findInPages(queryClient.getQueryData<Pages<Step>>(stepKeys.byTrip(tripId)), id)
        : undefined,
  });
}

/** Step counts on trip cards and the world map change with every step change. */
function invalidateTrip(queryClient: ReturnType<typeof useQueryClient>, tripId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: stepKeys.byTrip(tripId) }),
    queryClient.invalidateQueries({ queryKey: stepKeys.world() }),
    queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
    queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }),
  ]);
}

export function useCreateStep() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: StepInput) => {
      const { data, error } = await supabase
        .from('steps')
        .insert(await toColumns(input))
        .select('*')
        .single();
      if (error) throw error;
      return toStep(data);
    },
    onMutate: async (input) => {
      const key = stepKeys.byTrip(input.tripId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Pages<Step>>(key);
      // The timeline sorts by arrival, so appending is enough.
      queryClient.setQueryData<Pages<Step>>(key, (data) =>
        appendToPages(data, toOptimisticStep(tempId(), input, null)),
      );
      return { previous };
    },
    onError: (_error, input, context) => {
      queryClient.setQueryData(stepKeys.byTrip(input.tripId), context?.previous);
    },
    onSettled: (_data, _error, input) => invalidateTrip(queryClient, input.tripId),
  });
}

export function useUpdateStep() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: StepInput }) => {
      const { data, error } = await supabase
        .from('steps')
        .update(await toColumns(input))
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw error;
      return toStep(data);
    },
    onMutate: async ({ id, input }) => {
      const key = stepKeys.byTrip(input.tripId);
      await queryClient.cancelQueries({ queryKey: stepKeys.all });
      const previousList = queryClient.getQueryData<Pages<Step>>(key);
      const previousDetail = queryClient.getQueryData<Step | null>(stepKeys.detail(id));
      const existing = findInPages(previousList, id);
      const optimistic = toOptimisticStep(id, input, existing?.tripDayId ?? null);
      queryClient.setQueryData<Pages<Step>>(key, (data) => updateInPages(data, id, optimistic));
      queryClient.setQueryData(stepKeys.detail(id), optimistic);
      return { previousList, previousDetail };
    },
    onError: (_error, { id, input }, context) => {
      queryClient.setQueryData(stepKeys.byTrip(input.tripId), context?.previousList);
      queryClient.setQueryData(stepKeys.detail(id), context?.previousDetail);
    },
    // Visibility may have changed: move the step's photos to the right bucket.
    onSuccess: () => void syncMediaBuckets(),
    onSettled: (_data, _error, { id, input }) =>
      Promise.all([
        invalidateTrip(queryClient, input.tripId),
        queryClient.invalidateQueries({ queryKey: stepKeys.detail(id) }),
      ]),
  });
}

export function useDeleteStep() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id }: { id: string; tripId: string }) => {
      const { error } = await supabase.from('steps').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, tripId }) => {
      const key = stepKeys.byTrip(tripId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Pages<Step>>(key);
      queryClient.setQueryData<Pages<Step>>(key, (data) => removeFromPages(data, id));
      return { previous };
    },
    onError: (_error, { tripId }, context) => {
      queryClient.setQueryData(stepKeys.byTrip(tripId), context?.previous);
    },
    onSuccess: (_data, { id }) => {
      queryClient.removeQueries({ queryKey: stepKeys.detail(id) });
      // Its photos now belong to the trip, which may change their bucket.
      void syncMediaBuckets();
    },
    onSettled: (_data, _error, { tripId }) => invalidateTrip(queryClient, tripId),
  });
}
