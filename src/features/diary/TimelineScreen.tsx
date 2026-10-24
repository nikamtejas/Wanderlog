import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Icon, PressableScale, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { SuggestButton } from '../ai/components/SuggestButton';
import { useSaveTripDescription } from '../ai/api';

import { useTripSteps } from '../steps/api';
import { groupStepsByDay } from '../steps/grouping';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useTrip } from '../trips/api';
import { formatDay, formatTime, toISODate } from '../trips/dates';
import type { Trip } from '../trips/types';
import { diaryBodies, useDiaryEntries } from './api';
import { buildDiaryDays, buildTimeline, type TimelineItem } from './days';

const t = strings.diary;

export function TimelineScreen({ tripId }: { tripId: string }) {
  const trip = useTrip(tripId);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader leading="back" leadingLabel={t.back} title={t.timeline} />
      {trip.isLoading ? (
        <View className="gap-3 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={48} radius={12} />
          <Skeleton height={64} radius={12} />
          <Skeleton height={64} radius={12} />
        </View>
      ) : trip.isError || !trip.data ? (
        <EmptyState
          icon="alert-circle-outline"
          title={trip.isError ? t.loadError : t.tripNotFound}
          actionLabel={trip.isError ? t.retry : undefined}
          onAction={trip.isError ? () => trip.refetch() : undefined}
        />
      ) : (
        <Timeline trip={trip.data} />
      )}
    </SafeAreaView>
  );
}

function Timeline({ trip }: { trip: Trip }) {
  const stepsQuery = useTripSteps(trip.id);
  const entries = useDiaryEntries(trip.id);
  const saveDescription = useSaveTripDescription();
  const today = toISODate(new Date());

  const items = useMemo(() => {
    const days = buildDiaryDays(trip.start_date, trip.end_date, today);
    const groups = groupStepsByDay(stepsQuery.data?.pages.flat() ?? [], trip.start_date);
    const complete = stepsQuery.isSuccess && !stepsQuery.hasNextPage;
    return buildTimeline(days, groups, diaryBodies(entries.data), complete);
  }, [trip, today, stepsQuery.data, stepsQuery.isSuccess, stepsQuery.hasNextPage, entries.data]);

  if (stepsQuery.isError) {
    return (
      <EmptyState
        icon="cloud-offline-outline"
        title={t.loadError}
        actionLabel={t.retry}
        onAction={() => void stepsQuery.refetch()}
      />
    );
  }

  return (
    <FlashList
      data={items}
      keyExtractor={(item) => item.key}
      getItemType={(item) => item.type}
      renderItem={({ item }) => <TimelineRow item={item} tripId={trip.id} />}
      contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40, paddingTop: 8 }}
      onEndReached={() => {
        if (stepsQuery.hasNextPage && !stepsQuery.isFetchingNextPage) {
          void stepsQuery.fetchNextPage();
        }
      }}
      ListHeaderComponent={
        <View className="flex-row items-center justify-between gap-3 pt-2">
          <Text variant="caption" tone="muted" className="flex-1">
            {trip.description ?? trip.title}
          </Text>
          <SuggestButton
            target={{ type: 'trip', tripId: trip.id }}
            outputs={['blog', 'vlog', 'caption']}
            notes={trip.description ?? ''}
            maxLength={2000}
            applyLabel={strings.ai.useTrip}
            onApply={(description) => saveDescription.mutateAsync({ tripId: trip.id, description })}
          />
        </View>
      }
      ListEmptyComponent={
        <View className="gap-3" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={48} radius={12} />
          <Skeleton height={64} radius={12} />
        </View>
      }
      ListFooterComponent={
        stepsQuery.isFetchingNextPage ? <Skeleton height={64} radius={12} /> : null
      }
    />
  );
}

function TimelineRow({ item, tripId }: { item: TimelineItem; tripId: string }) {
  const { colors } = useTheme();

  if (item.type === 'day') {
    const { day } = item;
    return (
      <PressableScale
        onPress={() =>
          router.push({
            pathname: '/trips/[tripId]/diary',
            params: { tripId, day: day.date },
          })
        }
        accessibilityLabel={t.openDay(day.dayNumber)}
        className="mt-5 flex-row items-start gap-3 rounded-lg bg-surface px-4 py-3"
      >
        <View className="h-10 w-10 items-center justify-center rounded-full bg-accent">
          <Text variant="label" tone="onAccent">
            {day.dayNumber}
          </Text>
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="heading">{t.dayLabel(day.dayNumber)}</Text>
          <Text variant="caption" tone="muted">
            {formatDay(day.date)}
          </Text>
          {item.diaryPreview ? (
            <Text tone="muted" numberOfLines={2} className="mt-1 italic">
              {item.diaryPreview}
            </Text>
          ) : !item.hasSteps ? (
            <Text variant="caption" tone="muted" className="mt-1">
              {t.timelineEmpty}
            </Text>
          ) : null}
        </View>
        <Icon name="book-outline" size={20} color={colors.accent} />
      </PressableScale>
    );
  }

  const { step } = item;
  const heading = step.title ?? step.placeName ?? strings.steps.stepNumber(item.number);
  return (
    <PressableScale
      haptic={false}
      onPress={() =>
        router.push({ pathname: '/steps/[stepId]', params: { stepId: step.id, tripId } })
      }
      accessibilityLabel={`${heading}, ${formatTime(new Date(step.arrivedAt))}`}
      className="flex-row gap-3 pl-[19px]"
    >
      {/* The line that connects a day's steps. */}
      <View className="items-center">
        <View className="h-3 w-0.5 bg-line" />
        <View className="h-3 w-3 rounded-full border-2 border-accent bg-canvas" />
        <View className={`w-0.5 flex-1 ${item.isLastOfDay ? '' : 'bg-line'}`} />
      </View>
      <View className="flex-1 flex-row items-center justify-between gap-3 py-3">
        <View className="flex-1">
          <Text variant="bodyStrong" numberOfLines={1}>
            {heading}
          </Text>
          {step.title && step.placeName ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {step.placeName}
            </Text>
          ) : null}
        </View>
        <Text variant="label" tone="muted">
          {formatTime(new Date(step.arrivedAt))}
        </Text>
      </View>
    </PressableScale>
  );
}
