import { useLocalSearchParams } from 'expo-router';

import { EventGuestsScreen } from '@/features/events/EventGuestsScreen';

export default function EventGuestsRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <EventGuestsScreen eventId={eventId} />;
}
