import { useLocalSearchParams } from 'expo-router';

import { EventChatScreen } from '@/features/events/EventChatScreen';

export default function EventChatRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <EventChatScreen eventId={eventId} />;
}
