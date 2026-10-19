import { useLocalSearchParams } from 'expo-router';

import { ConnectionsScreen } from '@/features/social/ConnectionsScreen';

export default function ConnectionsRoute() {
  const { userId, tab } = useLocalSearchParams<{ userId: string; tab?: string }>();
  return (
    <ConnectionsScreen
      userId={userId}
      initialTab={tab === 'following' ? 'following' : 'followers'}
    />
  );
}
