import { View } from 'react-native';

import { EmptyState } from '@/components/ui';
import { strings } from '@/lib/strings';

/** Shown instead of a map in Expo Go and on web, where MapLibre can't run. */
export function MapUnavailable() {
  return (
    <View className="flex-1 justify-center">
      <EmptyState
        icon="map-outline"
        title={strings.map.unavailableTitle}
        message={strings.map.unavailableBody}
      />
    </View>
  );
}
