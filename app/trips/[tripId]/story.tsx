import { useLocalSearchParams } from 'expo-router';

import { StoryScreen } from '@/features/story/StoryScreen';

export default function TripStoryRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <StoryScreen tripId={tripId} />;
}
