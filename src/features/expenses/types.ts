import type { Database } from '@/types/database';

export type ExpenseRow = Database['public']['Tables']['expenses']['Row'];
export type ExpenseCategory = Database['public']['Enums']['expense_category'];

/** An expense as the app uses it (camelCase). */
export type Expense = {
  id: string;
  tripId: string;
  stepId: string | null;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  /** null until a rate was found (e.g. saved offline). */
  amountHome: number | null;
  homeCurrency: string;
  fxRate: number | null;
  note: string | null;
  spentAt: string; // ISO timestamp
  /** Server version, for offline conflict checks; missing on rows not yet synced. */
  updatedAt?: string;
};

export type ExpenseInput = {
  tripId: string;
  stepId: string | null;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  note: string;
  spentAt: Date;
};
