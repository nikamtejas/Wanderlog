import { useLocalSearchParams } from 'expo-router';

import { TripMapScreen } from '@/features/map/TripMapScreen';

export default function TripMapRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <TripMapScreen tripId={tripId} />;
}
