import { Platform, View } from 'react-native';

import { Button, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

/**
 * Google and Apple sign-in are prepared but not wired yet: they need OAuth client IDs
 * and a development build. Until then they explain that they're coming soon.
 */
export function SocialButtons() {
  const toast = useToast();
  const comingSoon = () => toast.show({ message: strings.common.comingSoon });

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        <View className="h-px flex-1 bg-line" />
        <Text variant="caption" tone="muted">
          {strings.auth.orContinueWith}
        </Text>
        <View className="h-px flex-1 bg-line" />
      </View>
      <Button
        label={strings.auth.google}
        icon="logo-google"
        variant="secondary"
        fullWidth
        onPress={comingSoon}
      />
      {Platform.OS === 'ios' ? (
        <Button
          label={strings.auth.apple}
          icon="logo-apple"
          variant="secondary"
          fullWidth
          onPress={comingSoon}
        />
      ) : null}
    </View>
  );
}
