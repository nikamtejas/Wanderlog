import { toISODate } from '../trips/dates';
import { roundMoney } from './money';
import type { Expense, ExpenseCategory } from './types';

/** Where and when a step happened, to place expenses in a country. */
export type StepPlace = { id: string; countryCode: string | null; arrivedAt: string };

export type Bucket<K extends string> = { key: K; total: number; count: number };

export type ExpenseSummary = {
  /** In the home currency; only converted expenses count. */
  total: number;
  homeCurrency: string;
  averagePerDay: number;
  perDay: Bucket<string>[]; // key: 'YYYY-MM-DD', earliest first
  perCountry: Bucket<string>[]; // key: country code or 'unknown', biggest first
  perCategory: Bucket<ExpenseCategory>[]; // biggest first
  /** Expenses without a rate yet (saved offline); left out of every total. */
  unconvertedCount: number;
};

export const UNKNOWN_COUNTRY = 'unknown';

function add<K extends string>(map: Map<K, Bucket<K>>, key: K, amount: number) {
  const bucket = map.get(key) ?? { key, total: 0, count: 0 };
  // Sum in cents so many small amounts don't drift (0.1 + 0.2 !== 0.3).
  bucket.total = roundMoney(bucket.total + amount, 2);
  bucket.count += 1;
  map.set(key, bucket);
}

const biggestFirst = <K extends string>(buckets: Bucket<K>[]) =>
  buckets.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));

/**
 * The country an expense belongs to: its step's country, else the country of the first
 * step that day, else unknown.
 */
export function countryFor(
  expense: Pick<Expense, 'stepId' | 'spentAt'>,
  stepsById: ReadonlyMap<string, StepPlace>,
  firstCountryByDate: ReadonlyMap<string, string>,
): string {
  const ownCountry = expense.stepId ? stepsById.get(expense.stepId)?.countryCode : null;
  if (ownCountry) return ownCountry;
  return firstCountryByDate.get(toISODate(new Date(expense.spentAt))) ?? UNKNOWN_COUNTRY;
}

/**
 * Totals per day, country and category in the home currency.
 * `tripDays` is how many days the trip has had so far (for the daily average).
 */
export function summarize(
  expenses: readonly Expense[],
  steps: readonly StepPlace[],
  homeCurrency: string,
  tripDays: number,
): ExpenseSummary {
  const stepsById = new Map(steps.map((step) => [step.id, step]));
  const firstCountryByDate = new Map<string, string>();
  for (const step of [...steps].sort((a, b) => Date.parse(a.arrivedAt) - Date.parse(b.arrivedAt))) {
    const date = toISODate(new Date(step.arrivedAt));
    if (step.countryCode && !firstCountryByDate.has(date)) {
      firstCountryByDate.set(date, step.countryCode);
    }
  }

  const perDay = new Map<string, Bucket<string>>();
  const perCountry = new Map<string, Bucket<string>>();
  const perCategory = new Map<ExpenseCategory, Bucket<ExpenseCategory>>();
  let total = 0;
  let unconvertedCount = 0;

  for (const expense of expenses) {
    // Totals only make sense in one currency; a snapshot in another home currency
    // (the user changed it later) or a missing rate is left out and counted.
    if (expense.amountHome === null || expense.homeCurrency !== homeCurrency) {
      unconvertedCount += 1;
      continue;
    }
    const amount = expense.amountHome;
    total = roundMoney(total + amount, 2);
    add(perDay, toISODate(new Date(expense.spentAt)), amount);
    add(perCountry, countryFor(expense, stepsById, firstCountryByDate), amount);
    add(perCategory, expense.category, amount);
  }

  return {
    total,
    homeCurrency,
    averagePerDay: tripDays > 0 ? roundMoney(total / tripDays, 2) : 0,
    perDay: [...perDay.values()].sort((a, b) => a.key.localeCompare(b.key)),
    perCountry: biggestFirst([...perCountry.values()]),
    perCategory: biggestFirst([...perCategory.values()]),
    unconvertedCount,
  };
}

/** Share of the total as a whole percentage, for chart labels. */
export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}
