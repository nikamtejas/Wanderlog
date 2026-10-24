import { useLocalSearchParams } from 'expo-router';

import { PlanScreen } from '@/features/planner/PlanScreen';

export default function PlanRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <PlanScreen tripId={tripId} />;
}
