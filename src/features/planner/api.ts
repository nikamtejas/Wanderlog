import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

import { getRate } from '../expenses/fx';
import { useTripChanges } from '../groups/realtime';
import { parseEwkbPoint, toEwkt } from '../steps/geo';
import { tripKeys } from '../trips/api';
import { toISODate } from '../trips/dates';
import { sortStops } from './plan';
import type { PlannedStop, PlannedStopInput, TripBudget } from './types';

// The plan and budget of a trip (planner migration): only the trip's group reads them.
// Contributors add and reorder stops, the owner and co-organizers set the budget.

/** A plan stays within this; the database copies at most 300 stops from a template too. */
const STOP_LIMIT = 300;

export const plannerKeys = {
  all: ['planner'] as const,
  stops: (tripId: string) => [...plannerKeys.all, 'stops', tripId] as const,
  budget: (tripId: string) => [...plannerKeys.all, 'budget', tripId] as const,
  rates: (currencies: string[], to: string) =>
    [...plannerKeys.all, 'rates', to, ...currencies] as const,
};

type StopRow = Database['public']['Tables']['planned_stops']['Row'];

function toStop(row: StopRow): PlannedStop {
  return {
    id: row.id,
    tripId: row.trip_id,
    createdBy: row.created_by,
    title: row.title,
    placeName: row.place_name,
    location: row.location ? parseEwkbPoint(row.location as string) : null,
    countryCode: row.country_code,
    plannedDate: row.planned_date,
    nights: row.nights,
    estimatedCost: row.estimated_cost,
    estimatedCurrency: row.estimated_currency,
    note: row.note,
    position: row.position,
    stepId: row.step_id,
    createdAt: row.created_at,
  };
}

function toColumns(input: PlannedStopInput) {
  return {
    title: input.title?.trim() || null,
    place_name: input.placeName?.trim() || null,
    location: input.location ? toEwkt(input.location) : null,
    country_code: input.countryCode,
    planned_date: input.plannedDate,
    nights: input.nights,
    estimated_cost: input.estimatedCost,
    estimated_currency: input.estimatedCost === null ? null : input.estimatedCurrency,
    note: input.note?.trim() || null,
  };
}

/** The trip's plan in order, kept live while mounted (the group plans together). */
export function usePlannedStops(tripId: string) {
  const queryClient = useQueryClient();
  useTripChanges(tripId, 'planned_stops', () => {
    void queryClient.invalidateQueries({ queryKey: plannerKeys.stops(tripId) });
  });
  return useQuery({
    queryKey: plannerKeys.stops(tripId),
    queryFn: async (): Promise<PlannedStop[]> => {
      const { data, error } = await supabase
        .from('planned_stops')
        .select('*')
        .eq('trip_id', tripId)
        .order('planned_date', { ascending: true, nullsFirst: false })
        .order('position', { ascending: true })
        .limit(STOP_LIMIT);
      if (error) throw error;
      return sortStops(data.map(toStop));
    },
  });
}

function useInvalidateStops(tripId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: plannerKeys.stops(tripId) });
}

export function useAddPlannedStop(tripId: string) {
  const invalidate = useInvalidateStops(tripId);
  return useMutation({
    mutationFn: async ({ input, position }: { input: PlannedStopInput; position: number }) => {
      const { data, error } = await supabase
        .from('planned_stops')
        .insert({ trip_id: tripId, position, ...toColumns(input) })
        .select('*')
        .single();
      if (error) throw error;
      return toStop(data);
    },
    onSettled: invalidate,
  });
}

export function useUpdatePlannedStop(tripId: string) {
  const invalidate = useInvalidateStops(tripId);
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: PlannedStopInput }) => {
      const { error } = await supabase.from('planned_stops').update(toColumns(input)).eq('id', id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

/** Saves new positions (from moveStop), showing the new order right away. */
export function useMovePlannedStops(tripId: string) {
  const queryClient = useQueryClient();
  const key = plannerKeys.stops(tripId);
  return useMutation({
    mutationFn: async (changes: { id: string; position: number }[]) => {
      for (const change of changes) {
        const { error } = await supabase
          .from('planned_stops')
          .update({ position: change.position })
          .eq('id', change.id);
        if (error) throw error;
      }
    },
    onMutate: async (changes) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<PlannedStop[]>(key);
      const byId = new Map(changes.map((change) => [change.id, change.position]));
      queryClient.setQueryData<PlannedStop[]>(key, (stops) =>
        stops
          ? sortStops(
              stops.map((stop) => ({ ...stop, position: byId.get(stop.id) ?? stop.position })),
            )
          : stops,
      );
      return { previous };
    },
    onError: (_error, _changes, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** Links a visited stop to the step it became (or clears it with null). */
export function useLinkStopToStep(tripId: string) {
  const invalidate = useInvalidateStops(tripId);
  return useMutation({
    mutationFn: async ({ id, stepId }: { id: string; stepId: string | null }) => {
      const { error } = await supabase
        .from('planned_stops')
        .update({ step_id: stepId })
        .eq('id', id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

export function useDeletePlannedStop(tripId: string) {
  const invalidate = useInvalidateStops(tripId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('planned_stops').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

// ── Budget ──────────────────────────────────────────────────────────────

export function useTripBudget(tripId: string) {
  return useQuery({
    queryKey: plannerKeys.budget(tripId),
    queryFn: async (): Promise<TripBudget | null> => {
      const { data, error } = await supabase
        .from('trip_budgets')
        .select('amount, currency')
        .eq('trip_id', tripId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Sets the budget, or removes it with null. Owner and co-organizers only. */
export function useSetTripBudget(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (budget: TripBudget | null) => {
      const { error } = budget
        ? await supabase
            .from('trip_budgets')
            .upsert({ trip_id: tripId, amount: budget.amount, currency: budget.currency })
        : await supabase.from('trip_budgets').delete().eq('trip_id', tripId);
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: plannerKeys.budget(tripId) }),
  });
}

/**
 * Today's rates from each currency into `to` (Frankfurter, cached on the device per day).
 * A currency whose rate can't be fetched (offline) is left out; the estimate says which.
 */
export function usePlanRates(currencies: string[], to: string | undefined) {
  const sorted = [...new Set(currencies)].filter((c) => c !== to).sort();
  return useQuery({
    queryKey: plannerKeys.rates(sorted, to ?? ''),
    enabled: !!to && sorted.length > 0,
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const today = toISODate(new Date());
      const rates: Record<string, number> = {};
      await Promise.all(
        sorted.map(async (from) => {
          try {
            rates[from] = await getRate(from, to!, today, today);
          } catch {
            // Shown as "not converted yet".
          }
        }),
      );
      return rates;
    },
  });
}

// ── Templates ───────────────────────────────────────────────────────────

/** Copies a public trip's route into a new private trip of mine. Returns the new trip's id. */
export function useCopyAsTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      tripId,
      startDate,
      title,
    }: {
      tripId: string;
      startDate: string;
      title?: string;
    }) => {
      const { data, error } = await supabase.rpc('copy_trip_as_template', {
        p_trip_id: tripId,
        p_start_date: startDate,
        p_title: title?.trim() || undefined,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tripKeys.list() }),
  });
}
