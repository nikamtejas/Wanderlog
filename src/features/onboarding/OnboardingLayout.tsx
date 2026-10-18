import { router, useNavigation } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

export const ONBOARDING_STEPS = 2;

type OnboardingLayoutProps = {
  title: string;
  body?: string;
  /** 1-based step; shows the progress bar. */
  step?: number;
  showBack?: boolean;
  /** Pinned to the bottom (primary actions). */
  footer?: ReactNode;
  children?: ReactNode;
};

/** Shared frame for onboarding and auth: back button, progress, title, content, footer. */
export function OnboardingLayout({
  title,
  body,
  step,
  showBack = false,
  footer,
  children,
}: OnboardingLayoutProps) {
  // The screen's own navigator knows its history at render time; router.canGoBack() can lag.
  const navigation = useNavigation();
  const canGoBack = showBack && navigation.canGoBack();

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="min-h-14 flex-row items-center gap-3 px-3">
          {canGoBack ? (
            <IconButton
              icon="chevron-back"
              variant="plain"
              accessibilityLabel={strings.common.back}
              onPress={() => router.back()}
            />
          ) : null}
          {step ? <Progress step={step} /> : null}
        </View>

        <View className="gap-2 px-6 pb-4 pt-2">
          <Text variant="title">{title}</Text>
          {body ? <Text tone="muted">{body}</Text> : null}
        </View>

        <View className="flex-1">{children}</View>

        {footer ? <View className="gap-2 px-6 pb-4 pt-3">{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <View
      className="flex-1 flex-row gap-1.5 pr-3"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={strings.onboarding.stepLabel(step, ONBOARDING_STEPS)}
      accessibilityValue={{ min: 1, max: ONBOARDING_STEPS, now: step }}
    >
      {Array.from({ length: ONBOARDING_STEPS }, (_, index) => (
        <View
          key={index}
          className={`h-1 flex-1 rounded-full ${index < step ? 'bg-accent' : 'bg-line'}`}
        />
      ))}
    </View>
  );
}
