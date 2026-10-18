import { View } from 'react-native';

import { Chip, Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useDaySteps } from '../../diary/api';
import type { Step } from '../../steps/types';

const t = strings.expenses;

type PlaceSheetContentProps = {
  tripId: string;
  date: string;
  selectedId: string | null;
  onSelect: (step: Step | null) => void;
};

/** The places of the expense's day, to link the expense to one (or to none). */
export function PlaceSheetContent({ tripId, date, selectedId, onSelect }: PlaceSheetContentProps) {
  const steps = useDaySteps(tripId, date);

  if (steps.isLoading) return <Skeleton height={40} radius={20} />;

  return (
    <View className="flex-row flex-wrap gap-2 pb-2">
      <Chip
        label={t.noPlace}
        icon="calendar-outline"
        selected={selectedId === null}
        onPress={() => onSelect(null)}
      />
      {steps.data?.map((step) => (
        <Chip
          key={step.id}
          label={step.title ?? step.placeName ?? t.place}
          icon="location-outline"
          selected={step.id === selectedId}
          onPress={() => onSelect(step)}
        />
      ))}
      {steps.data?.length === 0 ? (
        <Text variant="caption" tone="muted" className="w-full">
          {t.noPlacesThatDay}
        </Text>
      ) : null}
    </View>
  );
}
