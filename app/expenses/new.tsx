import { useLocalSearchParams } from 'expo-router';

import { ExpenseFormScreen } from '@/features/expenses/ExpenseFormScreen';

export default function NewExpenseRoute() {
  const { tripId, stepId } = useLocalSearchParams<{ tripId?: string; stepId?: string }>();
  return <ExpenseFormScreen tripId={tripId} stepId={stepId} />;
}
