import { useLocalSearchParams } from 'expo-router';

import { TravelBookScreen } from '@/features/book/TravelBookScreen';

export default function TravelBookRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <TravelBookScreen tripId={tripId} />;
}
