import type { Expense, ExpenseInput } from './types';

/**
 * Queued expense writes are saved as JSON (see features/offline), so the time
 * travels as an ISO string and becomes a Date again when the write runs.
 */
export type StoredExpenseInput = Omit<ExpenseInput, 'spentAt'> & { spentAt: string };
export const storeExpenseInput = (input: ExpenseInput): StoredExpenseInput => ({
  ...input,
  spentAt: input.spentAt.toISOString(),
});
export const reviveExpenseInput = (input: StoredExpenseInput): ExpenseInput => ({
  ...input,
  spentAt: new Date(input.spentAt),
});

/** What the list shows before the server answers: converted only if no rate is needed. */
export function toOptimisticExpense(
  id: string,
  input: StoredExpenseInput,
  homeCurrency: string | undefined,
): Expense {
  const sameCurrency = !homeCurrency || homeCurrency === input.currency;
  return {
    id,
    tripId: input.tripId,
    stepId: input.stepId,
    category: input.category,
    amount: input.amount,
    currency: input.currency,
    amountHome: sameCurrency ? input.amount : null,
    homeCurrency: homeCurrency ?? input.currency,
    fxRate: sameCurrency ? 1 : null,
    note: input.note.trim() || null,
    spentAt: input.spentAt,
  };
}
