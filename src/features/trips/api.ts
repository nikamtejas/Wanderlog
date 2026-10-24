import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';

import {
  findInPages,
  prependToPages,
  removeFromPages,
  updateInPages,
  type Pages,
} from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';

import { syncMediaBuckets } from '../media/sync';
import {
  assertEditWins,
  isAlreadyInserted,
  offlineMutation,
  rememberOwnWrite,
  reportSyncIssue,
  type EditStamp,
} from '../offline/sync';

import type { Trip, TripInput } from './types';

const PAGE_SIZE = 20;
const tripSelect = '*, steps(count)' as const;

export const tripKeys = {
  all: ['trips'] as const,
  list: () => [...tripKeys.all, 'list'] as const,
  detail: (id: string) => [...tripKeys.all, 'detail', id] as const,
};

export const tripMutationKeys = {
  create: [...tripKeys.all, 'create'] as const,
  update: [...tripKeys.all, 'update'] as const,
  delete: [...tripKeys.all, 'delete'] as const,
};

type TripWithCountRow = Omit<Trip, 'stepCount'> & { steps: { count: number }[] };

function toTrip({ steps, ...row }: TripWithCountRow): Trip {
  return { ...row, stepCount: steps[0]?.count ?? 0 };
}

function toColumns(input: TripInput) {
  return {
    title: input.title.trim(),
    description: input.description.trim() || null,
    start_date: input.startDate,
    end_date: input.endDate,
    visibility: input.visibility,
  };
}

async function fetchTripsPage(page: number): Promise<Trip[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const from = page * PAGE_SIZE;
  const { data, error } = await supabase
    .from('trips')
    .select(tripSelect)
    // RLS also returns other people's public trips; this list is "my trips".
    .eq('owner_id', userId)
    .order('start_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  return data.map(toTrip);
}

async function currentUserId(): Promise<string | undefined> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id;
}

async function fetchTrip(id: string): Promise<Trip | null> {
  const { data, error } = await supabase
    .from('trips')
    .select(tripSelect)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const trip = toTrip(data);
  // steps(count) only counts my own steps (the steps table is author-only). Count what's
  // shared with me instead, so followers and group trips get the whole trip's count.
  const shared = await supabase
    .from('shared_steps')
    .select('id', { count: 'exact', head: true })
    .eq('trip_id', id);
  return shared.error || shared.count === null
    ? trip
    : { ...trip, stepCount: Math.max(shared.count, trip.stepCount) };
}

export function useTrips() {
  return useInfiniteQuery({
    queryKey: tripKeys.list(),
    queryFn: ({ pageParam }) => fetchTripsPage(pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
  });
}

export function useTrip(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: tripKeys.detail(id),
    queryFn: () => fetchTrip(id),
    enabled: id.length > 0,
    // Show the row from the list instantly while the detail loads.
    placeholderData: () => findInPages(queryClient.getQueryData<Pages<Trip>>(tripKeys.list()), id),
  });
}

/**
 * Writes are queued while offline (see features/offline). Variables must stay JSON:
 * they are saved to disk and replayed after a restart. Ids and edit times are made
 * on the phone when the user saves.
 */
export type CreateTripVars = { id: string; input: TripInput; editedAt: string };
export type UpdateTripVars = { id: string; input: TripInput } & EditStamp;
export type DeleteTripVars = { id: string };

type ListContext = { previous: Pages<Trip> | undefined };
type EditContext = {
  previousList: Pages<Trip> | undefined;
  previousDetail: Trip | null | undefined;
};

/** Called once at start-up, before the saved cache is restored (see setupOfflineMutations). */
export function registerTripMutations(queryClient: QueryClient) {
  queryClient.setMutationDefaults<void, Error, CreateTripVars, ListContext>(
    tripMutationKeys.create,
    {
      ...offlineMutation,
      mutationFn: async ({ id, input }) => {
        const { data, error } = await supabase
          .from('trips')
          .insert({ id, ...toColumns(input) })
          .select('updated_at')
          .maybeSingle();
        if (error && !isAlreadyInserted(error)) throw error;
        await rememberOwnWrite(id, data?.updated_at);
      },
      onMutate: async ({ id, input, editedAt }) => {
        await queryClient.cancelQueries({ queryKey: tripKeys.list() });
        const previous = queryClient.getQueryData<Pages<Trip>>(tripKeys.list());
        const optimistic: Trip = {
          ...toColumns(input),
          id,
          owner_id: (await currentUserId()) ?? '',
          allow_join_requests: false,
          template_of: null,
          created_at: editedAt,
          updated_at: editedAt,
          stepCount: 0,
        };
        queryClient.setQueryData<Pages<Trip>>(tripKeys.list(), (data) =>
          prependToPages(data, optimistic),
        );
        // So the new trip opens offline. Literal key: steps/api imports this file.
        queryClient.setQueryData(tripKeys.detail(id), optimistic);
        queryClient.setQueryData<Pages<unknown>>(['steps', 'trip', id], {
          pages: [[]],
          pageParams: [0],
        });
        return { previous };
      },
      onError: (error, { id }, context) => {
        queryClient.setQueryData(tripKeys.list(), context?.previous);
        queryClient.removeQueries({ queryKey: tripKeys.detail(id) });
        reportSyncIssue(error);
      },
      onSettled: (_data, _error, { id }) =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
          queryClient.invalidateQueries({ queryKey: tripKeys.detail(id) }),
        ]),
    },
  );

  queryClient.setMutationDefaults<void, Error, UpdateTripVars, EditContext>(
    tripMutationKeys.update,
    {
      ...offlineMutation,
      mutationFn: async ({ id, input, ...edit }) => {
        const { data: current, error: readError } = await supabase
          .from('trips')
          .select('updated_at')
          .eq('id', id)
          .maybeSingle();
        if (readError) throw readError;
        await assertEditWins(id, current, edit);
        const { data, error } = await supabase
          .from('trips')
          .update(toColumns(input))
          .eq('id', id)
          .select('updated_at')
          .maybeSingle();
        if (error) throw error;
        await rememberOwnWrite(id, data?.updated_at);
      },
      onMutate: async ({ id, input }) => {
        await queryClient.cancelQueries({ queryKey: tripKeys.all });
        const previousList = queryClient.getQueryData<Pages<Trip>>(tripKeys.list());
        const previousDetail = queryClient.getQueryData<Trip | null>(tripKeys.detail(id));
        const patch = toColumns(input);
        queryClient.setQueryData<Pages<Trip>>(tripKeys.list(), (data) =>
          updateInPages(data, id, patch),
        );
        queryClient.setQueryData<Trip | null>(tripKeys.detail(id), (trip) =>
          trip ? { ...trip, ...patch } : trip,
        );
        return { previousList, previousDetail };
      },
      onError: (error, { id }, context) => {
        queryClient.setQueryData(tripKeys.list(), context?.previousList);
        queryClient.setQueryData(tripKeys.detail(id), context?.previousDetail);
        reportSyncIssue(error);
      },
      // Visibility may have changed: move photos in or out of media-public.
      onSuccess: () => void syncMediaBuckets(),
      onSettled: () => queryClient.invalidateQueries({ queryKey: tripKeys.all }),
    },
  );

  queryClient.setMutationDefaults<void, Error, DeleteTripVars, ListContext>(
    tripMutationKeys.delete,
    {
      ...offlineMutation,
      mutationFn: async ({ id }) => {
        const { error } = await supabase.from('trips').delete().eq('id', id);
        if (error) throw error;
      },
      onMutate: async ({ id }) => {
        await queryClient.cancelQueries({ queryKey: tripKeys.list() });
        const previous = queryClient.getQueryData<Pages<Trip>>(tripKeys.list());
        queryClient.setQueryData<Pages<Trip>>(tripKeys.list(), (data) => removeFromPages(data, id));
        queryClient.removeQueries({ queryKey: tripKeys.detail(id) });
        return { previous };
      },
      onError: (error, _vars, context) => {
        queryClient.setQueryData(tripKeys.list(), context?.previous);
        reportSyncIssue(error);
      },
      onSettled: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
          // The deleted trip's steps (and the world map). Literal key: steps/api imports this file.
          queryClient.invalidateQueries({ queryKey: ['steps'] }),
        ]),
    },
  );
}

// The code for these lives in registerTripMutations; the hooks only name the queue entry.
export const useCreateTrip = () =>
  useMutation<void, Error, CreateTripVars, ListContext>({ mutationKey: tripMutationKeys.create });
export const useUpdateTrip = () =>
  useMutation<void, Error, UpdateTripVars, EditContext>({ mutationKey: tripMutationKeys.update });
export const useDeleteTrip = () =>
  useMutation<void, Error, DeleteTripVars, ListContext>({ mutationKey: tripMutationKeys.delete });
