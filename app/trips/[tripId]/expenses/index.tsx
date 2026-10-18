import { useLocalSearchParams } from 'expo-router';

import { ExpensesScreen } from '@/features/expenses/ExpensesScreen';

export default function TripExpensesRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <ExpensesScreen tripId={tripId} />;
}
