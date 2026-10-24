import { useLocalSearchParams } from 'expo-router';

import { BucketListScreen } from '@/features/bucket/BucketListScreen';

export default function BucketListRoute() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  return <BucketListScreen userId={userId} />;
}
