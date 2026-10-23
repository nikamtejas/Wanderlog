import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { expenseKeys } from '../expenses/api';
import { storyKeys } from '../story/api';
import { MAX_MEMBERS } from './roles';
import type { Debt, SplitShare } from './splits';
import type { SplitMethod } from './types';

// Splits are written only by set_expense_splits and settle_up (group_trips_planning migration),
// which check membership, that shares add up, and who may settle.

export const splitKeys = {
  all: ['splits'] as const,
  balances: (tripId: string) => [...splitKeys.all, 'balances', tripId] as const,
  expense: (expenseId: string) => [...splitKeys.all, 'expense', expenseId] as const,
};

export type ExpenseSplit = SplitShare & { settled: boolean; settledAt: string | null };

/** Open debts on the trip, summed in the database (never every expense). */
export function useTripBalances(tripId: string) {
  return useQuery({
    queryKey: splitKeys.balances(tripId),
    queryFn: async (): Promise<Debt[]> => {
      const { data, error } = await supabase.rpc('trip_balances', { p_trip_id: tripId });
      if (error) throw error;
      return data.map((row) => ({
        debtorId: row.debtor_id,
        creditorId: row.creditor_id,
        currency: row.currency,
        amount: Number(row.amount),
      }));
    },
  });
}

/** Who is in one expense's split (for the split form and the expense detail). */
export function useExpenseSplits(expenseId: string) {
  return useQuery({
    queryKey: splitKeys.expense(expenseId),
    queryFn: async (): Promise<ExpenseSplit[]> => {
      const { data, error } = await supabase
        .from('expense_splits')
        .select('user_id, share, settled, settled_at')
        .eq('expense_id', expenseId)
        .order('share', { ascending: false })
        .limit(MAX_MEMBERS);
      if (error) throw error;
      return data.map((row) => ({
        userId: row.user_id,
        share: Number(row.share),
        settled: row.settled,
        settledAt: row.settled_at,
      }));
    },
  });
}

function useInvalidateSplits() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: splitKeys.all }),
      queryClient.invalidateQueries({ queryKey: expenseKeys.all }),
      queryClient.invalidateQueries({ queryKey: storyKeys.all }),
    ]);
}

/** Split my expense (shares from splitEqually / splitByPercent / custom). [] removes the split. */
export function useSetExpenseSplits() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: async ({
      expenseId,
      method,
      shares,
    }: {
      expenseId: string;
      method: SplitMethod;
      shares: readonly SplitShare[];
    }) => {
      const { error } = await supabase.rpc('set_expense_splits', {
        p_expense_id: expenseId,
        p_method: method,
        p_splits: shares.map((s) => ({ user_id: s.userId, share: s.share })),
      });
      if (error) throw error;
    },
    onSettled: () => invalidate(),
  });
}

/** Settle every open share between me and one person on this trip. Resolves to how many. */
export function useSettleUp(tripId: string) {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await supabase.rpc('settle_up', {
        p_trip_id: tripId,
        p_user_id: userId,
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => invalidate(),
  });
}

/** Mark one share paid (or not). The payer or the person in the split may. */
export function useSetShareSettled() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: async ({
      expenseId,
      userId,
      settled,
    }: {
      expenseId: string;
      userId: string;
      settled: boolean;
    }) => {
      const { error } = await supabase
        .from('expense_splits')
        .update({ settled })
        .eq('expense_id', expenseId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    onSettled: () => invalidate(),
  });
}
