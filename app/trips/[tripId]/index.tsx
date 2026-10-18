import { useLocalSearchParams } from 'expo-router';

import { TripDetailScreen } from '@/features/trips/TripDetailScreen';

export default function TripRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <TripDetailScreen tripId={tripId} />;
}
