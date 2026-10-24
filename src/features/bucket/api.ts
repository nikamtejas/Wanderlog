import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

import { parseEwkbPoint, toEwkt } from '../steps/geo';
import type { BucketItem, BucketItemInput, BucketVisibility } from './types';

// Bucket lists (planner migration). Mine in full; someone else's only as each item's
// visibility allows, never a place inside their hidden zones (RLS decides).

const PAGE_SIZE = 50;
/** The map shows at most this many of someone's places. */
const MAP_LIMIT = 500;

export const bucketKeys = {
  all: ['bucket'] as const,
  list: (userId: string) => [...bucketKeys.all, 'list', userId] as const,
  map: (userId: string) => [...bucketKeys.all, 'map', userId] as const,
};

type BucketRow = Database['public']['Tables']['bucket_list_items']['Row'];

function toItem(row: BucketRow): BucketItem {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    placeName: row.place_name,
    location: row.location ? parseEwkbPoint(row.location as string) : null,
    countryCode: row.country_code,
    note: row.note,
    visibility: row.visibility as BucketVisibility,
    doneAt: row.done_at,
    doneTripId: row.done_trip_id,
    createdAt: row.created_at,
  };
}

function toColumns(input: BucketItemInput) {
  return {
    title: input.title.trim(),
    place_name: input.placeName?.trim() || null,
    location: input.location ? toEwkt(input.location) : null,
    country_code: input.countryCode,
    note: input.note?.trim() || null,
    visibility: input.visibility,
  };
}

/** Someone's list: still to do first (newest first), then what's done. */
export function useBucketList(userId: string | undefined) {
  return useInfiniteQuery({
    queryKey: bucketKeys.list(userId ?? ''),
    enabled: !!userId,
    initialPageParam: 0,
    getNextPageParam: (lastPage: BucketItem[], allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('bucket_list_items')
        .select('*')
        .eq('owner_id', userId!)
        .order('done_at', { ascending: false, nullsFirst: true })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(pageParam * PAGE_SIZE, pageParam * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      return data.map(toItem);
    },
  });
}

/** One item (for editing my own). */
export function useBucketItem(id: string | undefined) {
  return useQuery({
    queryKey: [...bucketKeys.all, 'item', id ?? ''],
    enabled: !!id,
    queryFn: async (): Promise<BucketItem | null> => {
      const { data, error } = await supabase
        .from('bucket_list_items')
        .select('*')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data ? toItem(data) : null;
    },
  });
}

/** Someone's places on the bucket list map (items with a location). */
export function useBucketMap(userId: string | undefined) {
  return useQuery({
    queryKey: bucketKeys.map(userId ?? ''),
    enabled: !!userId,
    queryFn: async (): Promise<BucketItem[]> => {
      const { data, error } = await supabase
        .from('bucket_list_items')
        .select('*')
        .eq('owner_id', userId!)
        .not('location', 'is', null)
        .order('created_at', { ascending: false })
        .limit(MAP_LIMIT);
      if (error) throw error;
      return data.map(toItem);
    },
  });
}

function useInvalidateBucket() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: bucketKeys.all });
}

export function useAddBucketItem() {
  const invalidate = useInvalidateBucket();
  return useMutation({
    mutationFn: async (input: BucketItemInput) => {
      const { data, error } = await supabase
        .from('bucket_list_items')
        .insert(toColumns(input))
        .select('*')
        .single();
      if (error) throw error;
      return toItem(data);
    },
    onSettled: invalidate,
  });
}

export function useUpdateBucketItem() {
  const invalidate = useInvalidateBucket();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: BucketItemInput }) => {
      const { error } = await supabase
        .from('bucket_list_items')
        .update(toColumns(input))
        .eq('id', id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

/** Ticks an item off (optionally with the trip that did it), or back on with done = false. */
export function useSetBucketItemDone() {
  const invalidate = useInvalidateBucket();
  return useMutation({
    mutationFn: async ({
      id,
      done,
      tripId = null,
    }: {
      id: string;
      done: boolean;
      tripId?: string | null;
    }) => {
      const { error } = await supabase
        .from('bucket_list_items')
        .update({
          done_at: done ? new Date().toISOString() : null,
          done_trip_id: done ? tripId : null,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

export function useDeleteBucketItem() {
  const invalidate = useInvalidateBucket();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('bucket_list_items').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}
