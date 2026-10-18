import { strings } from '@/lib/strings';

import { daysBetween, formatDate, toISODate } from '../trips/dates';

const e = strings.expenses.errors;

/** numeric(12, 2) in the database. */
export const MAX_AMOUNT = 9_999_999_999.99;

export type ExpenseErrors = Partial<Record<'amount' | 'note' | 'spentAt', string>>;

export function validateExpense(
  values: { amount: number | null; note: string; spentAt: Date },
  trip: { start_date: string; end_date: string | null },
): ExpenseErrors {
  const errors: ExpenseErrors = {};
  if (values.amount === null || values.amount <= 0) errors.amount = e.amountRequired;
  else if (values.amount > MAX_AMOUNT) errors.amount = e.amountTooBig;
  if (values.note.trim().length > 500) errors.note = e.noteTooLong;

  const date = toISODate(values.spentAt);
  if (daysBetween(trip.start_date, date) < 0) {
    errors.spentAt = e.beforeTrip(formatDate(trip.start_date));
  } else if (trip.end_date && daysBetween(trip.end_date, date) > 0) {
    errors.spentAt = e.afterTrip(formatDate(trip.end_date));
  }
  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;
