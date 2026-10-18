import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Icon, IconButton, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { AddMedia } from '../media/components/AddMedia';
import { MediaStrip } from '../media/components/MediaStrip';
import { useTripSteps } from '../steps/api';
import { StepRow } from '../steps/components/StepRow';
import { groupStepsByDay, toTimelineRows, type TimelineRow } from '../steps/grouping';
import type { Step } from '../steps/types';
import { useTrip } from './api';
import { ScreenHeader } from './components/ScreenHeader';
import { visibilityIcon } from './components/VisibilityPicker';
import { formatDate, formatDay } from './dates';
import type { Trip } from './types';

const t = strings.trips;

export function TripDetailScreen({ tripId }: { tripId: string }) {
  const tripQuery = useTrip(tripId);
  const trip = tripQuery.data;

  const edit = () => router.push({ pathname: '/trips/[tripId]/edit', params: { tripId } });

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader
        leading="back"
        leadingLabel={t.back}
        trailing={
          trip ? (
            <IconButton
              icon="create-outline"
              variant="plain"
              accessibilityLabel={t.edit}
              onPress={edit}
            />
          ) : null
        }
      />
      {tripQuery.isPending ? (
        <View className="gap-3 px-6 pt-2" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={40} width="70%" />
          <Skeleton height={18} width="45%" />
          <Skeleton height={88} radius={16} />
        </View>
      ) : trip ? (
        <Timeline trip={trip} />
      ) : tripQuery.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={strings.common.somethingWentWrong}
          actionLabel={t.retry}
          onAction={() => void tripQuery.refetch()}
        />
      ) : (
        <EmptyState icon="help-circle-outline" title={t.notFoundTitle} message={t.notFoundBody} />
      )}
    </SafeAreaView>
  );
}

function Timeline({ trip }: { trip: Trip }) {
  const { colors } = useTheme();
  const stepsQuery = useTripSteps(trip.id);
  const steps = useMemo(() => stepsQuery.data?.pages.flat() ?? [], [stepsQuery.data]);
  const rows = useMemo(
    () => toTimelineRows(groupStepsByDay(steps, trip.start_date)),
    [steps, trip.start_date],
  );

  const addStep = () => router.push({ pathname: '/steps/new', params: { tripId: trip.id } });

  return (
    <FlashList
      data={rows}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.type}
      renderItem={({ item }) => <TimelineItem row={item} tripId={trip.id} />}
      contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
      onEndReached={() => {
        if (stepsQuery.hasNextPage && !stepsQuery.isFetchingNextPage) {
          void stepsQuery.fetchNextPage();
        }
      }}
      ListHeaderComponent={<TripHeader trip={trip} steps={steps} onAddStep={addStep} />}
      ListEmptyComponent={
        stepsQuery.isPending ? (
          <View className="gap-3" accessible accessibilityLabel={strings.ui.loading}>
            <Skeleton height={72} radius={16} />
            <Skeleton height={72} radius={16} />
          </View>
        ) : stepsQuery.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={strings.common.somethingWentWrong}
            actionLabel={t.retry}
            onAction={() => void stepsQuery.refetch()}
          />
        ) : (
          <EmptyState icon="location-outline" title={t.noStepsTitle} message={t.noStepsBody} />
        )
      }
      ListFooterComponent={
        stepsQuery.isFetchingNextPage ? (
          <ActivityIndicator className="py-6" color={colors.accent} />
        ) : null
      }
    />
  );
}

function TripHeader({
  trip,
  steps,
  onAddStep,
}: {
  trip: Trip;
  steps: readonly Step[];
  onAddStep: () => void;
}) {
  const { colors } = useTheme();
  const visibility = trip.visibility === 'public' ? 'public' : 'private';

  return (
    <View className="gap-3 pb-4 pt-2">
      <Text variant="display">{trip.title}</Text>
      <Text tone="muted">
        {t.dateRange(formatDate(trip.start_date), trip.end_date ? formatDate(trip.end_date) : null)}
      </Text>
      <View className="flex-row items-center gap-4">
        <Text variant="caption" tone="muted">
          {t.stepCount(trip.stepCount)}
        </Text>
        <View className="flex-row items-center gap-1">
          <Icon name={visibilityIcon(visibility)} size={14} color={colors.inkMuted} />
          <Text variant="caption" tone="muted">
            {strings.visibility[visibility]}
          </Text>
        </View>
      </View>
      {trip.description ? <Text>{trip.description}</Text> : null}
      <View className="flex-row flex-wrap gap-2 pt-2">
        <Button label={t.addStep} icon="add" onPress={onAddStep} />
        {trip.stepCount > 0 ? (
          <Button
            label={strings.map.viewOnMap}
            icon="map-outline"
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]/map', params: { tripId: trip.id } })
            }
          />
        ) : null}
      </View>
      <View className="gap-3 pt-4">
        <Text variant="label">{strings.media.sectionTitle}</Text>
        <MediaStrip tripId={trip.id} />
        <AddMedia trip={trip} steps={steps} />
      </View>
    </View>
  );
}

function TimelineItem({ row, tripId }: { row: TimelineRow; tripId: string }) {
  if (row.type === 'day') {
    return (
      <View className="flex-row items-baseline gap-2 pb-2 pt-5" accessibilityRole="header">
        <Text variant="heading">{t.dayLabel(row.dayNumber)}</Text>
        <Text variant="caption" tone="muted">
          {formatDay(row.date)}
        </Text>
      </View>
    );
  }
  return (
    <View className="pb-3">
      <StepRow
        step={row.step}
        number={row.number}
        onPress={() =>
          router.push({ pathname: '/steps/[stepId]', params: { stepId: row.step.id, tripId } })
        }
      />
    </View>
  );
}
