import { router } from 'expo-router';
import { lazy, Suspense, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, IconButton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { groupStepsByDay, toTimelineRows } from '../steps/grouping';
import type { Step } from '../steps/types';
import { useTrip } from '../trips/api';
import { formatTime } from '../trips/dates';
import { useTripMapSteps } from './api';
import { dayColor } from './geojson';
import { MapUnavailable } from './MapUnavailable';
import { isMapSupported } from './support';

// Loaded only when maps are supported, so Expo Go never evaluates the native module.
const TripMap = lazy(() => import('./TripMap').then((module) => ({ default: module.TripMap })));

const m = strings.map;

export function TripMapScreen({ tripId }: { tripId: string }) {
  const insets = useSafeAreaInsets();
  const trip = useTrip(tripId);
  const steps = useTripMapSteps(tripId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const content = !isMapSupported ? (
    <MapUnavailable />
  ) : trip.isPending || steps.isPending ? (
    <Loading />
  ) : !trip.data || steps.isError ? (
    <View className="flex-1 justify-center">
      <EmptyState
        icon="cloud-offline-outline"
        title={m.loadError}
        actionLabel={strings.trips.retry}
        onAction={() => void steps.refetch()}
      />
    </View>
  ) : steps.data.length === 0 ? (
    <View className="flex-1 justify-center">
      <EmptyState icon="location-outline" title={m.noStepsTitle} message={m.noStepsBody} />
    </View>
  ) : (
    <>
      <Suspense fallback={<Loading />}>
        <TripMap
          steps={steps.data}
          tripStart={trip.data.start_date}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </Suspense>
      <StepPreview
        steps={steps.data}
        tripStart={trip.data.start_date}
        selectedId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </>
  );

  return (
    <View className="flex-1 bg-canvas">
      {content}
      {/* Floating so the map can fill the whole screen. */}
      <View
        className="absolute left-4 right-4 flex-row items-center gap-2"
        style={{ top: insets.top + 8 }}
        pointerEvents="box-none"
      >
        <IconButton
          icon="chevron-back"
          variant="filled"
          accessibilityLabel={strings.trips.back}
          onPress={() => router.back()}
        />
        {trip.data ? (
          <View className="flex-1 rounded-full bg-surface px-4 py-2">
            <Text variant="bodyStrong" numberOfLines={1}>
              {trip.data.title}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Loading() {
  const { colors } = useTheme();
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator color={colors.accent} accessibilityLabel={m.loading} />
    </View>
  );
}

type StepPreviewProps = {
  steps: readonly Step[];
  tripStart: string;
  selectedId: string | null;
  onClose: () => void;
};

/** Card for the tapped marker, with the same day and number the map shows. */
function StepPreview({ steps, tripStart, selectedId, onClose }: StepPreviewProps) {
  const insets = useSafeAreaInsets();
  const rows = useMemo(() => toTimelineRows(groupStepsByDay(steps, tripStart)), [steps, tripStart]);

  let day = 0;
  let selected: { step: Step; number: number; day: number } | null = null;
  for (const row of rows) {
    if (row.type === 'day') day = row.dayNumber;
    else if (row.step.id === selectedId) selected = { step: row.step, number: row.number, day };
  }
  if (!selected) return null;

  const { step, number } = selected;
  const title = step.title ?? step.placeName ?? strings.steps.stepNumber(number);

  return (
    <View className="absolute left-4 right-4" style={{ bottom: insets.bottom + 40 }}>
      <Card>
        <View className="gap-1">
          <View className="flex-row items-center gap-2">
            {/* The caption names the day too, so color is never the only cue. */}
            <View
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: dayColor(selected.day) }}
            />
            <Text variant="caption" tone="muted" className="flex-1">
              {m.stepPreview(selected.day, number)} · {formatTime(new Date(step.arrivedAt))}
            </Text>
            <IconButton
              icon="close"
              variant="plain"
              accessibilityLabel={m.closePreview}
              onPress={onClose}
            />
          </View>
          <Text variant="heading" numberOfLines={1}>
            {title}
          </Text>
          {step.story ? (
            <Text tone="muted" numberOfLines={2}>
              {step.story}
            </Text>
          ) : null}
          <View className="pt-2">
            <Button
              label={m.openStep}
              variant="secondary"
              icon="create-outline"
              onPress={() =>
                router.push({
                  pathname: '/steps/[stepId]',
                  params: { stepId: step.id, tripId: step.tripId },
                })
              }
            />
          </View>
        </View>
      </Card>
    </View>
  );
}
