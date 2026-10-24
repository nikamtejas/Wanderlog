import { useLocalSearchParams } from 'expo-router';

import { EventFormScreen } from '@/features/events/EventFormScreen';

export default function EditEventRoute() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  return <EventFormScreen eventId={eventId} />;
}
