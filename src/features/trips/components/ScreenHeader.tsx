import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { IconButton, Text } from '@/components/ui';

type ScreenHeaderProps = {
  title?: string;
  /** 'close' for modals, 'back' for pushed screens. */
  leading: 'close' | 'back';
  leadingLabel: string;
  trailing?: ReactNode;
};

export function ScreenHeader({ title, leading, leadingLabel, trailing }: ScreenHeaderProps) {
  return (
    <View className="flex-row items-center justify-between gap-2 px-4 pb-2 pt-2">
      <IconButton
        icon={leading === 'close' ? 'close' : 'chevron-back'}
        variant="plain"
        accessibilityLabel={leadingLabel}
        onPress={() => router.back()}
      />
      {title ? (
        <Text variant="heading" numberOfLines={1} className="flex-1 text-center">
          {title}
        </Text>
      ) : (
        <View className="flex-1" />
      )}
      {/* Keeps the title centred when there is no trailing action. */}
      <View className="min-w-12 items-end">{trailing}</View>
    </View>
  );
}
