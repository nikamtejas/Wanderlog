import { useLocalSearchParams } from 'expo-router';

import { ExpenseSummaryScreen } from '@/features/expenses/ExpenseSummaryScreen';

export default function TripExpenseSummaryRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <ExpenseSummaryScreen tripId={tripId} />;
}
