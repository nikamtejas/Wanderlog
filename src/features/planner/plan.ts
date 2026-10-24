import { convert, roundMoney } from '../expenses/money';
import type { PlanEstimate, PlannedStop, TripBudget } from './types';

// Pure plan math: order, positions, nights and the estimated cost against the budget.

/** By date (undated stops last), then the order people put them in. */
export function sortStops<
  T extends Pick<PlannedStop, 'plannedDate' | 'position' | 'createdAt' | 'id'>,
>(stops: readonly T[]): T[] {
  return [...stops].sort((a, b) => {
    if (a.plannedDate !== b.plannedDate) {
      if (a.plannedDate === null) return 1;
      if (b.plannedDate === null) return -1;
      return a.plannedDate.localeCompare(b.plannedDate);
    }
    return (
      a.position - b.position || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
    );
  });
}

/** A new stop goes to the end. */
export function nextPosition(stops: readonly Pick<PlannedStop, 'position'>[]): number {
  return stops.reduce((max, stop) => Math.max(max, stop.position), 0) + 1;
}

/**
 * Moving one stop up or down in the (sorted) list. Returns only the positions that change,
 * so a move is one or two small updates. Moving across dates is done by changing the date.
 */
export function moveStop(
  sorted: readonly Pick<PlannedStop, 'id' | 'position' | 'plannedDate'>[],
  index: number,
  direction: -1 | 1,
): { id: string; position: number }[] {
  const stop = sorted[index];
  const other = sorted[index + direction];
  if (!stop || !other || stop.plannedDate !== other.plannedDate) return [];
  // Equal positions (e.g. copied stops) would swap to the same order: spread them first.
  if (stop.position === other.position) {
    return direction === 1
      ? [
          { id: other.id, position: stop.position },
          { id: stop.id, position: stop.position + 1 },
        ]
      : [
          { id: stop.id, position: other.position },
          { id: other.id, position: other.position + 1 },
        ];
  }
  return [
    { id: stop.id, position: other.position },
    { id: other.id, position: stop.position },
  ];
}

export function totalNights(stops: readonly Pick<PlannedStop, 'nights'>[]): number {
  return stops.reduce((sum, stop) => sum + (stop.nights ?? 0), 0);
}

/** Estimated costs added up per currency. */
export function costsByCurrency(
  stops: readonly Pick<PlannedStop, 'estimatedCost' | 'estimatedCurrency'>[],
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const stop of stops) {
    if (stop.estimatedCost === null || !stop.estimatedCurrency) continue;
    totals[stop.estimatedCurrency] = roundMoney(
      (totals[stop.estimatedCurrency] ?? 0) + stop.estimatedCost,
      2,
    );
  }
  return totals;
}

/** The plan in one currency. `rates`: how many `currency` one unit of each currency is worth. */
export function estimateIn(
  costs: Readonly<Record<string, number>>,
  currency: string,
  rates: Readonly<Record<string, number | undefined>>,
): PlanEstimate {
  let total = 0;
  const missing: string[] = [];
  for (const [from, amount] of Object.entries(costs)) {
    const rate = from === currency ? 1 : rates[from];
    if (rate === undefined) missing.push(from);
    else total = roundMoney(total + convert(amount, rate), 2);
  }
  return { total, currency, missing: missing.sort() };
}

export type BudgetStatus = { left: number; over: boolean; share: number };

/** How the estimate compares with the budget (both in the budget's currency). */
export function budgetStatus(estimate: PlanEstimate, budget: TripBudget): BudgetStatus {
  const left = roundMoney(budget.amount - estimate.total, 2);
  return {
    left,
    over: left < 0,
    share: budget.amount > 0 ? estimate.total / budget.amount : estimate.total > 0 ? Infinity : 0,
  };
}

export type PlanRow<T> =
  | { type: 'date'; key: string; date: string | null }
  | { type: 'stop'; key: string; stop: T; index: number };

/** Sorted stops with a heading whenever the date changes (index: position in `stops`). */
export function planRows<T extends Pick<PlannedStop, 'id' | 'plannedDate'>>(
  stops: readonly T[],
): PlanRow<T>[] {
  const rows: PlanRow<T>[] = [];
  stops.forEach((stop, index) => {
    if (index === 0 || stops[index - 1]!.plannedDate !== stop.plannedDate) {
      rows.push({
        type: 'date',
        key: `date-${stop.plannedDate ?? 'none'}`,
        date: stop.plannedDate,
      });
    }
    rows.push({ type: 'stop', key: stop.id, stop, index });
  });
  return rows;
}
