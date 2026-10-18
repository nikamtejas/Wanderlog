import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Icon, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { OnboardingLayout } from './OnboardingLayout';
import { useOnboarding } from './OnboardingProvider';

const t = strings.onboarding;

export function LocationScreen() {
  const { colors } = useTheme();
  const { update } = useOnboarding();
  const toast = useToast();
  const [requesting, setRequesting] = useState(false);

  const finish = () => {
    update({ completed: true });
    router.replace('/sign-up');
  };

  const allow = async () => {
    setRequesting(true);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) toast.show({ message: t.locationDenied });
    } catch {
      toast.show({ message: t.locationDenied });
    } finally {
      setRequesting(false);
      finish();
    }
  };

  return (
    <OnboardingLayout
      step={2}
      showBack
      title={t.locationTitle}
      footer={
        <>
          <Button
            label={t.allowLocation}
            icon="navigate"
            size="lg"
            fullWidth
            loading={requesting}
            onPress={allow}
          />
          <Button label={t.notNow} variant="ghost" fullWidth onPress={finish} />
        </>
      }
    >
      <View className="flex-1 items-center justify-center gap-6 px-8">
        <View className="h-28 w-28 items-center justify-center rounded-full bg-accent-soft">
          <Icon name="location" size={52} color={colors.accent} />
        </View>
        <Text tone="muted" className="text-center">
          {t.locationBody}
        </Text>
      </View>
    </OnboardingLayout>
  );
}
