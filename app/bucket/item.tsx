import { useLocalSearchParams } from 'expo-router';

import { BucketItemFormScreen } from '@/features/bucket/BucketItemFormScreen';

export default function BucketItemRoute() {
  const { itemId } = useLocalSearchParams<{ itemId?: string }>();
  return <BucketItemFormScreen itemId={itemId} />;
}
