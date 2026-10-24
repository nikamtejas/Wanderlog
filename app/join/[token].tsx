import { useLocalSearchParams } from 'expo-router';

import { JoinScreen } from '@/features/groups/JoinScreen';

export default function JoinRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <JoinScreen token={token} />;
}
