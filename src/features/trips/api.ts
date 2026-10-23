import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  findInPages,
  prependToPages,
  removeFromPages,
  tempId,
  updateInPages,
  type Pages,
} from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';

import { syncMediaBuckets } from '../media/sync';

import type { Trip, TripInput } from './types';

const PAGE_SIZE = 20;
const tripSelect = '*, steps(count)' as const;

export const tripKeys = {
  all: ['trips'] as const,
  list: () => [...tripKeys.all, 'list'] as const,
  detail: (id: string) => [...tripKeys.all, 'detail', id] as const,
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
  return data ? toTrip(data) : null;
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

export function useCreateTrip() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: TripInput) => {
      const { data, error } = await supabase
        .from('trips')
        .insert(toColumns(input))
        .select(tripSelect)
        .single();
      if (error) throw error;
      return toTrip(data);
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: tripKeys.list() });
      const previous = queryClient.getQueryData<Pages<Trip>>(tripKeys.list());
      const now = new Date().toISOString();
      const optimistic: Trip = {
        ...toColumns(input),
        id: tempId(),
        owner_id: (await currentUserId()) ?? '',
        allow_join_requests: false,
        created_at: now,
        updated_at: now,
        stepCount: 0,
      };
      queryClient.setQueryData<Pages<Trip>>(tripKeys.list(), (data) =>
        prependToPages(data, optimistic),
      );
      return { previous };
    },
    onError: (_error, _input, context) => {
      queryClient.setQueryData(tripKeys.list(), context?.previous);
    },
    onSuccess: (trip) => {
      queryClient.setQueryData(tripKeys.detail(trip.id), trip);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
  });
}

export function useUpdateTrip() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: TripInput }) => {
      const { data, error } = await supabase
        .from('trips')
        .update(toColumns(input))
        .eq('id', id)
        .select(tripSelect)
        .single();
      if (error) throw error;
      return toTrip(data);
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
    onError: (_error, { id }, context) => {
      queryClient.setQueryData(tripKeys.list(), context?.previousList);
      queryClient.setQueryData(tripKeys.detail(id), context?.previousDetail);
    },
    // Visibility may have changed: move photos in or out of media-public.
    onSuccess: () => void syncMediaBuckets(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: tripKeys.all }),
  });
}

export function useDeleteTrip() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('trips').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: tripKeys.list() });
      const previous = queryClient.getQueryData<Pages<Trip>>(tripKeys.list());
      queryClient.setQueryData<Pages<Trip>>(tripKeys.list(), (data) => removeFromPages(data, id));
      return { previous };
    },
    onError: (_error, _id, context) => {
      queryClient.setQueryData(tripKeys.list(), context?.previous);
    },
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: tripKeys.detail(id) });
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
        // The deleted trip's steps (and the world map). Literal key: steps/api imports this file.
        queryClient.invalidateQueries({ queryKey: ['steps'] }),
      ]),
  });
}
