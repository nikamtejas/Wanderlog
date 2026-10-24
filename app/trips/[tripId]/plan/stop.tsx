import { useLocalSearchParams } from 'expo-router';

import { StopFormScreen } from '@/features/planner/StopFormScreen';

export default function PlannedStopRoute() {
  const { tripId, stopId } = useLocalSearchParams<{ tripId: string; stopId?: string }>();
  return <StopFormScreen tripId={tripId} stopId={stopId} />;
}
