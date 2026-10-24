import { useLocalSearchParams } from 'expo-router';

import { EventFormScreen } from '@/features/events/EventFormScreen';

export default function NewEventRoute() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  return <EventFormScreen tripId={tripId} />;
}
