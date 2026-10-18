import { useLocalSearchParams } from 'expo-router';

import { ExpenseFormScreen } from '@/features/expenses/ExpenseFormScreen';

export default function EditExpenseRoute() {
  const { expenseId } = useLocalSearchParams<{ expenseId: string }>();
  return <ExpenseFormScreen expenseId={expenseId} />;
}
