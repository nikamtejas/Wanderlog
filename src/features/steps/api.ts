import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import {
  appendToPages,
  findInPages,
  removeFromPages,
  updateInPages,
  type Pages,
} from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

import { syncMediaBuckets } from '../media/sync';
import {
  assertEditWins,
  isAlreadyInserted,
  offlineMutation,
  rememberOwnWrite,
  reportSyncIssue,
  type EditStamp,
} from '../offline/sync';
import { tripKeys } from '../trips/api';
import { toISODate } from '../trips/dates';
import type { TripVisibility } from '../trips/types';
import { parseEwkbPoint, toEwkt } from './geo';
import { fromSharedStep, withVersions } from './shared';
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

export const stepMutationKeys = {
  create: [...stepKeys.all, 'create'] as const,
  update: [...stepKeys.all, 'update'] as const,
  delete: [...stepKeys.all, 'delete'] as const,
};

export function toStep(row: StepRow): Step {
  return {
    ...parseEwkbPoint(row.location as string),
    id: row.id,
    tripId: row.trip_id,
    tripDayId: row.trip_day_id,
    authorId: row.author_id,
    title: row.title,
    story: row.story,
    placeName: row.place_name,
    countryCode: row.country_code,
    arrivedAt: row.arrived_at,
    updatedAt: row.updated_at,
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

/**
 * One page of a trip's steps as I may see them (shared_steps), so followers and group
 * members see the trip too. My own steps also get their version from the steps table.
 */
async function fetchStepsPage(tripId: string, page: number): Promise<Step[]> {
  const from = page * PAGE_SIZE;
  const { data, error } = await supabase
    .from('shared_steps')
    .select('*')
    .eq('trip_id', tripId)
    .order('arrived_at', { ascending: true })
    .order('id', { ascending: true })
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  const steps = data.flatMap((row) => fromSharedStep(row) ?? []);
  const ids = steps.map((step) => step.id);
  if (ids.length === 0) return steps;
  // RLS returns only my own rows here.
  const versions = await supabase.from('steps').select('id, updated_at').in('id', ids);
  if (versions.error) throw versions.error;
  return withVersions(steps, versions.data);
}

/** My own step in full (for editing), else someone else's as shared with me. */
async function fetchStep(id: string): Promise<Step | null> {
  const own = await supabase.from('steps').select('*').eq('id', id).maybeSingle();
  if (own.error) throw own.error;
  if (own.data) return toStep(own.data);
  const shared = await supabase.from('shared_steps').select('*').eq('id', id).maybeSingle();
  if (shared.error) throw shared.error;
  return shared.data ? fromSharedStep(shared.data) : null;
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
function invalidateTrip(queryClient: QueryClient, tripId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: stepKeys.byTrip(tripId) }),
    queryClient.invalidateQueries({ queryKey: stepKeys.world() }),
    queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
    queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) }),
  ]);
}

/**
 * Queued writes are saved as JSON (see features/offline), so the arrival time
 * travels as an ISO string and becomes a Date again when the write runs.
 */
export type StoredStepInput = Omit<StepInput, 'arrivedAt'> & { arrivedAt: string };
export const storeStepInput = (input: StepInput): StoredStepInput => ({
  ...input,
  arrivedAt: input.arrivedAt.toISOString(),
});
const reviveStepInput = (input: StoredStepInput): StepInput => ({
  ...input,
  arrivedAt: new Date(input.arrivedAt),
});

export type CreateStepVars = { id: string; input: StoredStepInput; editedAt: string };
export type UpdateStepVars = { id: string; input: StoredStepInput } & EditStamp;
export type DeleteStepVars = { id: string; tripId: string };

type ListContext = { previous: Pages<Step> | undefined };
type EditContext = {
  previousList: Pages<Step> | undefined;
  previousDetail: Step | null | undefined;
};

/** Called once at start-up, before the saved cache is restored (see setupOfflineMutations). */
export function registerStepMutations(queryClient: QueryClient) {
  queryClient.setMutationDefaults<void, Error, CreateStepVars, ListContext>(
    stepMutationKeys.create,
    {
      ...offlineMutation,
      mutationFn: async ({ id, input }) => {
        const columns = await toColumns(reviveStepInput(input));
        const { data, error } = await supabase
          .from('steps')
          .insert({ id, ...columns })
          .select('updated_at')
          .maybeSingle();
        if (error && !isAlreadyInserted(error)) throw error;
        await rememberOwnWrite(id, data?.updated_at);
      },
      onMutate: async ({ id, input }) => {
        const key = stepKeys.byTrip(input.tripId);
        await queryClient.cancelQueries({ queryKey: key });
        const previous = queryClient.getQueryData<Pages<Step>>(key);
        const optimistic = toOptimisticStep(id, reviveStepInput(input), null);
        // The timeline sorts by arrival, so appending is enough.
        queryClient.setQueryData<Pages<Step>>(key, (data) => appendToPages(data, optimistic));
        queryClient.setQueryData(stepKeys.detail(id), optimistic);
        return { previous };
      },
      onError: (error, { id, input }, context) => {
        queryClient.setQueryData(stepKeys.byTrip(input.tripId), context?.previous);
        queryClient.removeQueries({ queryKey: stepKeys.detail(id) });
        reportSyncIssue(error);
      },
      onSettled: (_data, _error, { input }) => invalidateTrip(queryClient, input.tripId),
    },
  );

  queryClient.setMutationDefaults<void, Error, UpdateStepVars, EditContext>(
    stepMutationKeys.update,
    {
      ...offlineMutation,
      mutationFn: async ({ id, input, ...edit }) => {
        const { data: current, error: readError } = await supabase
          .from('steps')
          .select('updated_at')
          .eq('id', id)
          .maybeSingle();
        if (readError) throw readError;
        await assertEditWins(id, current, edit);
        const columns = await toColumns(reviveStepInput(input));
        const { data, error } = await supabase
          .from('steps')
          .update(columns)
          .eq('id', id)
          .select('updated_at')
          .maybeSingle();
        if (error) throw error;
        await rememberOwnWrite(id, data?.updated_at);
      },
      onMutate: async ({ id, input }) => {
        const key = stepKeys.byTrip(input.tripId);
        await queryClient.cancelQueries({ queryKey: stepKeys.all });
        const previousList = queryClient.getQueryData<Pages<Step>>(key);
        const previousDetail = queryClient.getQueryData<Step | null>(stepKeys.detail(id));
        const existing = findInPages(previousList, id);
        const optimistic = toOptimisticStep(
          id,
          reviveStepInput(input),
          existing?.tripDayId ?? null,
        );
        queryClient.setQueryData<Pages<Step>>(key, (data) => updateInPages(data, id, optimistic));
        queryClient.setQueryData(stepKeys.detail(id), optimistic);
        return { previousList, previousDetail };
      },
      onError: (error, { id, input }, context) => {
        queryClient.setQueryData(stepKeys.byTrip(input.tripId), context?.previousList);
        queryClient.setQueryData(stepKeys.detail(id), context?.previousDetail);
        reportSyncIssue(error);
      },
      // Visibility may have changed: move the step's photos to the right bucket.
      onSuccess: () => void syncMediaBuckets(),
      onSettled: (_data, _error, { id, input }) =>
        Promise.all([
          invalidateTrip(queryClient, input.tripId),
          queryClient.invalidateQueries({ queryKey: stepKeys.detail(id) }),
        ]),
    },
  );

  queryClient.setMutationDefaults<void, Error, DeleteStepVars, ListContext>(
    stepMutationKeys.delete,
    {
      ...offlineMutation,
      mutationFn: async ({ id }) => {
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
      onError: (error, { tripId }, context) => {
        queryClient.setQueryData(stepKeys.byTrip(tripId), context?.previous);
        reportSyncIssue(error);
      },
      onSuccess: (_data, { id }) => {
        queryClient.removeQueries({ queryKey: stepKeys.detail(id) });
        // Its photos now belong to the trip, which may change their bucket.
        void syncMediaBuckets();
      },
      onSettled: (_data, _error, { tripId }) => invalidateTrip(queryClient, tripId),
    },
  );
}

// The code for these lives in registerStepMutations; the hooks only name the queue entry.
export const useCreateStep = () =>
  useMutation<void, Error, CreateStepVars, ListContext>({ mutationKey: stepMutationKeys.create });
export const useUpdateStep = () =>
  useMutation<void, Error, UpdateStepVars, EditContext>({ mutationKey: stepMutationKeys.update });
export const useDeleteStep = () =>
  useMutation<void, Error, DeleteStepVars, ListContext>({ mutationKey: stepMutationKeys.delete });
