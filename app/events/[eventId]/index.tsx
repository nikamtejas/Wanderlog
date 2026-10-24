import { useLocalSearchParams } from 'expo-router';

import { EventScreen } from '@/features/events/EventScreen';

export default function EventRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <EventScreen eventId={eventId} />;
}
