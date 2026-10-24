import { useLocalSearchParams } from 'expo-router';

import { MembersScreen } from '@/features/groups/MembersScreen';

export default function TripMembersRoute() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  return <MembersScreen tripId={tripId} />;
}
