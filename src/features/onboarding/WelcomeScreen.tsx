import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

const t = strings.onboarding;

export function WelcomeScreen() {
  const { colors } = useTheme();

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <View className="flex-1 justify-center gap-6 px-6">
        <View className="h-24 w-24 items-center justify-center rounded-full bg-accent-soft">
          <Icon name="earth" size={48} color={colors.accent} />
        </View>
        <Text variant="display">{strings.home.title}</Text>
        <Text variant="title">{t.welcomeTitle}</Text>
        <Text tone="muted">{t.welcomeBody}</Text>
      </View>
      <View className="gap-2 px-6 pb-4">
        <Button
          label={t.getStarted}
          size="lg"
          fullWidth
          onPress={() => router.push('/home-country')}
        />
        <Button
          label={t.haveAccount}
          variant="ghost"
          fullWidth
          onPress={() => router.push('/sign-in')}
        />
      </View>
    </SafeAreaView>
  );
}
