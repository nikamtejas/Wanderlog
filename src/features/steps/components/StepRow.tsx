import { View } from 'react-native';

import { Card, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useIsUnsynced } from '../../offline/useUnsynced';
import { formatTime } from '../../trips/dates';
import type { Step } from '../types';

type StepRowProps = { step: Step; number: number; onPress: () => void };

export function StepRow({ step, number, onPress }: StepRowProps) {
  const unsynced = useIsUnsynced(step.id);
  const time = formatTime(new Date(step.arrivedAt));
  const heading = step.title ?? step.placeName ?? strings.steps.stepNumber(number);
  // Show the place under a custom title, but not twice.
  const place = step.title && step.placeName !== step.title ? step.placeName : null;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={[
        strings.steps.stepNumber(number),
        heading,
        place,
        time,
        unsynced ? strings.offline.notSynced : null,
      ]
        .filter(Boolean)
        .join('. ')}
      className={unsynced ? 'opacity-70' : ''}
    >
      <View className="flex-row gap-4">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-accent">
          <Text variant="label" tone="onAccent">
            {number}
          </Text>
        </View>
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-baseline justify-between gap-2">
            <Text variant="bodyStrong" numberOfLines={1} className="flex-1">
              {heading}
            </Text>
            <Text variant="caption" tone="muted">
              {time}
            </Text>
          </View>
          {place ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {place}
            </Text>
          ) : null}
          {step.story ? (
            <Text tone="muted" numberOfLines={2} className="mt-1">
              {step.story}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
