import { useLocalSearchParams } from 'expo-router';

import { ProfileScreen } from '@/features/profiles/ProfileScreen';

export default function PersonProfileRoute() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <ProfileScreen userId={userId} showBack />;
}
