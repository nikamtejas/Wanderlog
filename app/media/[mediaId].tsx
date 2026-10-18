import { useLocalSearchParams } from 'expo-router';

import { MediaViewerScreen } from '@/features/media/MediaViewerScreen';

export default function MediaViewerRoute() {
  const { mediaId } = useLocalSearchParams<{ mediaId: string }>();
  return <MediaViewerScreen mediaId={mediaId} />;
}
