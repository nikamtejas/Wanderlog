import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { removeFromPages, updateInPages, type Pages } from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';

import { useTripChanges } from './realtime';

// Polls and the packing list of a group trip. Creating polls and voting go through database
// functions (group_trips_planning migration); packing items are written directly, with a
// trigger deciding who may rename them.

const PAGE_SIZE = 30;

export const planningKeys = {
  all: ['planning'] as const,
  polls: (tripId: string) => [...planningKeys.all, 'polls', tripId] as const,
  packing: (tripId: string) => [...planningKeys.all, 'packing', tripId] as const,
};

const nextPage = (lastPage: unknown[], allPages: unknown[][]) =>
  lastPage.length < PAGE_SIZE ? undefined : allPages.length;

const range = (page: number) => [page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1] as const;

// ── Polls ───────────────────────────────────────────────────────────────

export type PollOption = { id: string; label: string; voterIds: string[] };

export type Poll = {
  id: string;
  question: string;
  createdBy: string;
  allowsMultiple: boolean;
  closesAt: string | null;
  createdAt: string;
  options: PollOption[];
};

export const isPollOpen = (poll: Pick<Poll, 'closesAt'>, now: Date = new Date()) =>
  poll.closesAt === null || new Date(poll.closesAt).getTime() > now.getTime();

/** The trip's polls, newest first, with options in order and who voted for each. */
export function usePolls(tripId: string) {
  const queryClient = useQueryClient();
  useTripChanges(tripId, 'poll_votes', () =>
    queryClient.invalidateQueries({ queryKey: planningKeys.polls(tripId) }),
  );

  return useInfiniteQuery({
    queryKey: planningKeys.polls(tripId),
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }): Promise<Poll[]> => {
      const { data, error } = await supabase
        .from('polls')
        .select(
          'id, question, created_by, allows_multiple, closes_at, created_at, poll_options(id, label, position, poll_votes(user_id))',
        )
        .eq('trip_id', tripId)
        .order('created_at', { ascending: false })
        .range(...range(pageParam));
      if (error) throw error;
      return data.map((row) => ({
        id: row.id,
        question: row.question,
        createdBy: row.created_by,
        allowsMultiple: row.allows_multiple,
        closesAt: row.closes_at,
        createdAt: row.created_at,
        options: [...row.poll_options]
          .sort((a, b) => a.position - b.position)
          .map((option) => ({
            id: option.id,
            label: option.label,
            voterIds: option.poll_votes.map((vote) => vote.user_id),
          })),
      }));
    },
  });
}

export type NewPoll = {
  question: string;
  options: string[];
  allowsMultiple?: boolean;
  closesAt?: string | null;
};

export function useCreatePoll(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ question, options, allowsMultiple = false, closesAt = null }: NewPoll) => {
      const { data, error } = await supabase.rpc('create_poll', {
        p_trip_id: tripId,
        p_question: question.trim(),
        p_options: options.map((option) => option.trim()),
        p_allows_multiple: allowsMultiple,
        p_closes_at: closesAt ?? undefined,
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planningKeys.polls(tripId) }),
  });
}

/** Replace my vote ([] removes it). Shows my choice right away. */
export function useVote(tripId: string, myId: string) {
  const queryClient = useQueryClient();
  const key = planningKeys.polls(tripId);
  return useMutation({
    mutationFn: async ({ pollId, optionIds }: { pollId: string; optionIds: string[] }) => {
      const { error } = await supabase.rpc('vote_in_poll', {
        p_poll_id: pollId,
        p_option_ids: optionIds,
      });
      if (error) throw error;
    },
    onMutate: async ({ pollId, optionIds }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Pages<Poll>>(key);
      queryClient.setQueryData<Pages<Poll>>(key, (data) => {
        const poll = data?.pages.flat().find((p) => p.id === pollId);
        if (!poll) return data;
        const options = poll.options.map((option) => {
          const others = option.voterIds.filter((id) => id !== myId);
          return {
            ...option,
            voterIds: optionIds.includes(option.id) ? [...others, myId] : others,
          };
        });
        return updateInPages(data, pollId, { options });
      });
      return { previous };
    },
    onError: (_error, _vote, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** Close a poll now (its creator or a manager). */
export function useClosePoll(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (pollId: string) => {
      const { error } = await supabase
        .from('polls')
        .update({ closes_at: new Date().toISOString() })
        .eq('id', pollId);
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planningKeys.polls(tripId) }),
  });
}

export function useDeletePoll(tripId: string) {
  const queryClient = useQueryClient();
  const key = planningKeys.polls(tripId);
  return useMutation({
    mutationFn: async (pollId: string) => {
      const { error } = await supabase.from('polls').delete().eq('id', pollId);
      if (error) throw error;
    },
    onMutate: (pollId) =>
      queryClient.setQueryData<Pages<Poll>>(key, (d) => removeFromPages(d, pollId)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

// ── Packing list ────────────────────────────────────────────────────────

export type PackingItem = {
  id: string;
  label: string;
  quantity: number;
  createdBy: string;
  assignedTo: string | null;
  isChecked: boolean;
  checkedBy: string | null;
};

type PackingRow = {
  id: string;
  label: string;
  quantity: number;
  created_by: string;
  assigned_to: string | null;
  is_checked: boolean;
  checked_by: string | null;
};

const packingColumns = 'id, label, quantity, created_by, assigned_to, is_checked, checked_by';

function toPackingItem(row: PackingRow): PackingItem {
  return {
    id: row.id,
    label: row.label,
    quantity: row.quantity,
    createdBy: row.created_by,
    assignedTo: row.assigned_to,
    isChecked: row.is_checked,
    checkedBy: row.checked_by,
  };
}

/** The shared list in the order items were added; updates live while open. */
export function usePackingItems(tripId: string) {
  const queryClient = useQueryClient();
  useTripChanges(tripId, 'packing_items', () =>
    queryClient.invalidateQueries({ queryKey: planningKeys.packing(tripId) }),
  );

  return useInfiniteQuery({
    queryKey: planningKeys.packing(tripId),
    initialPageParam: 0,
    getNextPageParam: nextPage,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase
        .from('packing_items')
        .select(packingColumns)
        .eq('trip_id', tripId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(...range(pageParam));
      if (error) throw error;
      return data.map(toPackingItem);
    },
  });
}

export type PackingInput = { label: string; quantity?: number; assignedTo?: string | null };

export function useAddPackingItem(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ label, quantity = 1, assignedTo = null }: PackingInput) => {
      const { data, error } = await supabase
        .from('packing_items')
        .insert({ trip_id: tripId, label: label.trim(), quantity, assigned_to: assignedTo })
        .select(packingColumns)
        .single();
      if (error) throw error;
      return toPackingItem(data);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planningKeys.packing(tripId) }),
  });
}

/** Check off, take on (assign) or rename an item. Optimistic. */
export function useUpdatePackingItem(tripId: string) {
  const queryClient = useQueryClient();
  const key = planningKeys.packing(tripId);
  return useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<Pick<PackingItem, 'label' | 'quantity' | 'assignedTo' | 'isChecked'>>;
    }) => {
      const { error } = await supabase
        .from('packing_items')
        .update({
          label: patch.label?.trim(),
          quantity: patch.quantity,
          assigned_to: patch.assignedTo,
          is_checked: patch.isChecked,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Pages<PackingItem>>(key);
      queryClient.setQueryData<Pages<PackingItem>>(key, (data) =>
        updateInPages<PackingItem>(data, id, patch),
      );
      return { previous };
    },
    onError: (_error, _input, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useDeletePackingItem(tripId: string) {
  const queryClient = useQueryClient();
  const key = planningKeys.packing(tripId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('packing_items').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: (id) =>
      queryClient.setQueryData<Pages<PackingItem>>(key, (data) => removeFromPages(data, id)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
