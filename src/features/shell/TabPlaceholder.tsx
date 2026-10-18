import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Text, type IconName } from '@/components/ui';

type TabPlaceholderProps = {
  title: string;
  icon: IconName;
  emptyTitle: string;
  emptyBody: string;
  actionLabel?: string;
};

/** Temporary tab content until the feature that owns the tab is built. */
export function TabPlaceholder({
  title,
  icon,
  emptyTitle,
  emptyBody,
  actionLabel,
}: TabPlaceholderProps) {
  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <View className="px-6 pb-2 pt-4">
        <Text variant="display">{title}</Text>
      </View>
      <View className="flex-1 justify-center">
        <EmptyState
          icon={icon}
          title={emptyTitle}
          message={emptyBody}
          actionLabel={actionLabel}
          onAction={actionLabel ? () => router.push('/create') : undefined}
        />
      </View>
    </SafeAreaView>
  );
}
