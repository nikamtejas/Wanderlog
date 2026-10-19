import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { formatKm, type TripStats } from '../stats';

const t = strings.story;

/** "12 days · 3 countries · 1,240 km" in a short shared sentence, for the label and screen readers. */
export function statsLine(stats: TripStats): string {
  const parts = [t.days(stats.days)];
  if (stats.countries > 0) parts.push(t.countries(stats.countries));
  if (stats.km > 0) parts.push(t.km(formatKm(stats.km)));
  return parts.join(' · ');
}

type EndCardProps = { tripTitle: string; stats: TripStats; children?: ReactNode };

/** The emotional close: the journey in one line. Lines rise in one after another. */
export function EndCard({ tripTitle, stats, children }: EndCardProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const enter = (delay: number) =>
    reduceMotion ? undefined : FadeInDown.delay(delay).duration(600).springify().damping(18);

  return (
    <View
      className="items-center gap-4 rounded-xl bg-accent px-6 py-10"
      accessible
      accessibilityLabel={`${t.endTitle} ${tripTitle}. ${statsLine(stats)}`}
    >
      <Animated.View entering={enter(0)} style={styles.center}>
        <Icon name="heart" size={32} color={colors.onAccent} />
      </Animated.View>
      <Animated.View entering={enter(200)} style={styles.center}>
        <Text variant="display" tone="onAccent" className="text-center">
          {t.endTitle}
        </Text>
      </Animated.View>
      <Animated.View entering={enter(500)} style={styles.center}>
        <Text variant="title" tone="onAccent" className="text-center">
          {statsLine(stats)}
        </Text>
      </Animated.View>
      <Animated.View entering={enter(800)} style={styles.center}>
        <Text tone="onAccent" className="text-center opacity-90">
          {tripTitle} · {t.places(stats.places)}
        </Text>
      </Animated.View>
      {children ? <View className="mt-2 w-full gap-2">{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center' } });
