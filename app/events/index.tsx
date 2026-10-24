import { useLocalSearchParams } from 'expo-router';

import { EventsScreen } from '@/features/events/EventsScreen';

export default function EventsRoute() {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return <EventsScreen initialView={view === 'map' ? 'map' : 'list'} />;
}
