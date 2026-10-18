import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

export function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-canvas px-6">
      <Text variant="display">{strings.home.title}</Text>
      <Text tone="muted" className="mt-2 text-center">
        {strings.home.subtitle}
      </Text>
      {__DEV__ ? (
        <View className="mt-8">
          <Button
            label={strings.home.openUiGallery}
            variant="ghost"
            onPress={() => router.push('/dev/ui')}
          />
        </View>
      ) : null}
    </View>
  );
}
