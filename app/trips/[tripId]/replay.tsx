import { useLocalSearchParams } from 'expo-router';

import { ReplayScreen } from '@/features/story/ReplayScreen';

export default function TripReplayRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <ReplayScreen tripId={tripId} />;
}
