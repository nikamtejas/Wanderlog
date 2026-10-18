import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { toISODate } from '../trips/dates';
import { getRate } from './fx';
import { convert } from './money';
import type { StepPlace } from './totals';
import type { Expense, ExpenseInput, ExpenseRow } from './types';

const PAGE_SIZE = 50;
/** Summary totals read a trip's expenses in pages of this size. */
const SUMMARY_PAGE_SIZE = 500;
const SUMMARY_MAX_ROWS = 5000;

export const expenseKeys = {
  all: ['expenses'] as const,
  byTrip: (tripId: string) => [...expenseKeys.all, 'trip', tripId] as const,
  list: (tripId: string) => [...expenseKeys.byTrip(tripId), 'list'] as const,
  summary: (tripId: string) => [...expenseKeys.byTrip(tripId), 'summary'] as const,
  detail: (id: string) => [...expenseKeys.all, 'detail', id] as const,
  homeCurrency: ['profile', 'me', 'home-currency'] as const,
};

export function toExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    tripId: row.trip_id,
    stepId: row.step_id,
    category: row.category,
    amount: Number(row.amount),
    currency: row.currency,
    amountHome: row.amount_home === null ? null : Number(row.amount_home),
    homeCurrency: row.home_currency,
    fxRate: row.fx_rate === null ? null : Number(row.fx_rate),
    note: row.note,
    spentAt: row.spent_at,
  };
}

async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Not signed in');
  return id;
}

async function fetchHomeCurrency(): Promise<string> {
  const { data, error } = await supabase
    .from('profiles')
    .select('home_currency')
    .eq('id', await currentUserId())
    .single();
  if (error) throw error;
  return data.home_currency;
}

export function useHomeCurrency() {
  return useQuery({ queryKey: expenseKeys.homeCurrency, queryFn: fetchHomeCurrency });
}

async function fetchExpensesPage(tripId: string, page: number): Promise<Expense[]> {
  const from = page * PAGE_SIZE;
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('trip_id', tripId)
    .order('spent_at', { ascending: false })
    .order('id', { ascending: true })
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw error;
  return data.map(toExpense);
}

export function useTripExpenses(tripId: string) {
  return useInfiniteQuery({
    queryKey: expenseKeys.list(tripId),
    queryFn: ({ pageParam }) => fetchExpensesPage(tripId, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
  });
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: expenseKeys.detail(id ?? ''),
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('expenses')
        .select('*')
        .eq('id', id ?? '')
        .maybeSingle();
      if (error) throw error;
      return data ? toExpense(data) : null;
    },
  });
}

export type SummaryData = { expenses: Expense[]; steps: StepPlace[] };

/** Everything the totals need: the trip's expenses (paged, capped) and where its steps were. */
async function fetchSummaryData(tripId: string): Promise<SummaryData> {
  const expenses: Expense[] = [];
  for (let from = 0; from < SUMMARY_MAX_ROWS; from += SUMMARY_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .eq('trip_id', tripId)
      .order('spent_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + SUMMARY_PAGE_SIZE - 1);
    if (error) throw error;
    expenses.push(...data.map(toExpense));
    if (data.length < SUMMARY_PAGE_SIZE) break;
  }

  const { data: steps, error } = await supabase
    .from('steps')
    .select('id, country_code, arrived_at')
    .eq('trip_id', tripId)
    .limit(SUMMARY_MAX_ROWS);
  if (error) throw error;

  return {
    expenses,
    steps: steps.map((s) => ({ id: s.id, countryCode: s.country_code, arrivedAt: s.arrived_at })),
  };
}

export function useExpenseSummaryData(tripId: string) {
  return useQuery({
    queryKey: expenseKeys.summary(tripId),
    queryFn: () => fetchSummaryData(tripId),
  });
}

/** The day's rate from `currency` to the home currency, or null when it can't be fetched. */
async function conversionFor(currency: string, homeCurrency: string, spentAt: Date) {
  try {
    const rate = await getRate(currency, homeCurrency, toISODate(spentAt), toISODate(new Date()));
    return { rate, ok: true };
  } catch {
    return { rate: null, ok: false };
  }
}

async function toColumns(input: ExpenseInput, homeCurrency: string) {
  const { data: tripDayId, error } = await supabase.rpc('ensure_trip_day', {
    p_trip_id: input.tripId,
    p_date: toISODate(input.spentAt),
  });
  if (error) throw error;

  const { rate, ok } = await conversionFor(input.currency, homeCurrency, input.spentAt);
  return {
    columns: {
      trip_id: input.tripId,
      trip_day_id: tripDayId,
      step_id: input.stepId,
      category: input.category,
      amount: input.amount,
      currency: input.currency,
      home_currency: homeCurrency,
      fx_rate: rate,
      amount_home: rate === null ? null : convert(input.amount, rate),
      note: input.note.trim() || null,
      spent_at: input.spentAt.toISOString(),
    },
    converted: ok,
  };
}

function useInvalidateTrip() {
  const queryClient = useQueryClient();
  return (tripId: string) =>
    queryClient.invalidateQueries({ queryKey: expenseKeys.byTrip(tripId) });
}

/** Creates (no id) or updates an expense. Resolves to whether it could be converted. */
export function useSaveExpense() {
  const queryClient = useQueryClient();
  const invalidateTrip = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: ExpenseInput }) => {
      const homeCurrency = await queryClient.fetchQuery({
        queryKey: expenseKeys.homeCurrency,
        queryFn: fetchHomeCurrency,
      });
      const { columns, converted } = await toColumns(input, homeCurrency);
      const query = id
        ? supabase.from('expenses').update(columns).eq('id', id)
        : supabase.from('expenses').insert(columns);
      const { error } = await query;
      if (error) throw error;
      return { converted };
    },
    onSuccess: (_result, { id, input }) => {
      if (id) void queryClient.invalidateQueries({ queryKey: expenseKeys.detail(id) });
      return invalidateTrip(input.tripId);
    },
  });
}

export function useDeleteExpense() {
  const invalidateTrip = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ id }: { id: string; tripId: string }) => {
      const { error } = await supabase.from('expenses').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: (_result, { tripId }) => invalidateTrip(tripId),
  });
}

/** Retries conversion for expenses saved without a rate. Resolves to how many it fixed. */
export function useConvertPending() {
  const invalidateTrip = useInvalidateTrip();
  return useMutation({
    mutationFn: async ({ expenses }: { tripId: string; expenses: readonly Expense[] }) => {
      let fixed = 0;
      for (const expense of expenses.filter((x) => x.amountHome === null)) {
        const { rate } = await conversionFor(
          expense.currency,
          expense.homeCurrency,
          new Date(expense.spentAt),
        );
        if (rate === null) continue;
        const { error } = await supabase
          .from('expenses')
          .update({ fx_rate: rate, amount_home: convert(expense.amount, rate) })
          .eq('id', expense.id);
        if (!error) fixed += 1;
      }
      return fixed;
    },
    onSuccess: (_fixed, { tripId }) => invalidateTrip(tripId),
  });
}
