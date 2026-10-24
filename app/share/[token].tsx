import { useLocalSearchParams } from 'expo-router';

import { ShareTripScreen } from '@/features/share/ShareTripScreen';

export default function SharedTripRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <ShareTripScreen token={token} />;
}
