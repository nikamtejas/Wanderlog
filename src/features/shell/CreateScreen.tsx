import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Icon, IconButton, Text, useTheme, useToast, type IconName } from '@/components/ui';
import { strings } from '@/lib/strings';

const t = strings.add;

const options: { icon: IconName; title: string; body: string; href?: Href }[] = [
  { icon: 'map-outline', title: t.newTrip, body: t.newTripBody, href: '/trips/new' },
  { icon: 'location-outline', title: t.step, body: t.stepBody, href: '/steps/new' },
  { icon: 'book-outline', title: t.diary, body: t.diaryBody, href: '/diary' },
  { icon: 'wallet-outline', title: t.expense, body: t.expenseBody, href: '/expenses/new' },
  { icon: 'people-outline', title: t.event, body: t.eventBody, href: '/events/new' },
];

/** Opened by the centre "+" tab. Each option links to its feature once it exists. */
export function CreateScreen() {
  const { colors } = useTheme();
  const toast = useToast();

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-6 pb-2 pt-4">
        <Text variant="title">{t.title}</Text>
        <IconButton
          icon="close"
          variant="plain"
          accessibilityLabel={t.close}
          onPress={() => router.back()}
        />
      </View>
      <View className="gap-3 px-6 pt-4">
        {options.map((option) => (
          <Card
            key={option.title}
            accessibilityLabel={`${option.title}. ${option.body}`}
            onPress={() => {
              const { href } = option;
              // Replace this sheet with the form, so closing the form returns to the app.
              if (href) router.replace(href);
              else toast.show({ message: strings.common.comingSoon });
            }}
          >
            <View className="flex-row items-center gap-4">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-accent-soft">
                <Icon name={option.icon} color={colors.accent} />
              </View>
              <View className="flex-1">
                <Text variant="bodyStrong">{option.title}</Text>
                <Text variant="caption" tone="muted">
                  {option.body}
                </Text>
              </View>
              <Icon name="chevron-forward" size={18} color={colors.inkMuted} />
            </View>
          </Card>
        ))}
      </View>
    </SafeAreaView>
  );
}
