import { Text, View } from 'react-native';

import { strings } from '@/lib/strings';

export function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-stone-50 px-6 dark:bg-stone-900">
      <Text className="text-4xl font-semibold text-stone-900 dark:text-stone-50">
        {strings.home.title}
      </Text>
      <Text className="mt-2 text-center text-base text-stone-500 dark:text-stone-400">
        {strings.home.subtitle}
      </Text>
    </View>
  );
}
