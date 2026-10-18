import { Redirect } from 'expo-router';

import { UiGalleryScreen } from '@/features/dev/UiGalleryScreen';

export default function DevUiRoute() {
  if (!__DEV__) return <Redirect href="/" />;
  return <UiGalleryScreen />;
}
