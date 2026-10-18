import { useLocalSearchParams } from 'expo-router';

import { TimelineScreen } from '@/features/diary/TimelineScreen';

export default function TripTimelineRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <TimelineScreen tripId={tripId} />;
}
