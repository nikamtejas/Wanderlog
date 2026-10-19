import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { EmptyState, IconButton, selectionFeedback, Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useTrip } from '../trips/api';
import { formatDay, toISODate } from '../trips/dates';
import { useDiaryEntries, type DiaryEntries } from './api';
import { DayPage } from './components/DayPage';
import { buildDiaryDays, initialDayIndex, type DiaryDay } from './days';

const t = strings.diary;

type DiaryScreenProps = { tripId: string; initialDate?: string };

export function DiaryScreen({ tripId, initialDate }: DiaryScreenProps) {
  const trip = useTrip(tripId);
  const entries = useDiaryEntries(tripId);
  const today = toISODate(new Date());
  const days = useMemo(
    () => (trip.data ? buildDiaryDays(trip.data.start_date, trip.data.end_date, today) : []),
    [trip.data, today],
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader
        leading="back"
        leadingLabel={t.back}
        title={trip.data?.title ?? t.title}
        trailing={
          <View className="flex-row">
            <IconButton
              icon="film-outline"
              variant="plain"
              accessibilityLabel={strings.story.openStory}
              onPress={() => router.push({ pathname: '/trips/[tripId]/story', params: { tripId } })}
            />
            <IconButton
              icon="list-outline"
              variant="plain"
              accessibilityLabel={t.openTimeline}
              onPress={() =>
                router.push({ pathname: '/trips/[tripId]/timeline', params: { tripId } })
              }
            />
          </View>
        }
      />
      {trip.isLoading ? (
        <View className="gap-4 px-6 pt-4">
          <Skeleton width="60%" height={32} />
          <Skeleton height={72} radius={16} />
          <Skeleton height={200} radius={16} />
        </View>
      ) : trip.isError || !trip.data ? (
        <EmptyState
          icon="alert-circle-outline"
          title={trip.isError ? t.loadError : t.tripNotFound}
          actionLabel={trip.isError ? t.retry : undefined}
          onAction={trip.isError ? () => trip.refetch() : undefined}
        />
      ) : entries.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={t.loadError}
          actionLabel={t.retry}
          onAction={() => entries.refetch()}
        />
      ) : (
        <DayPager
          tripId={tripId}
          days={days}
          entries={entries.data}
          startIndex={initialDayIndex(days, today, initialDate)}
        />
      )}
    </SafeAreaView>
  );
}

type DayPagerProps = {
  tripId: string;
  days: DiaryDay[];
  entries: DiaryEntries | undefined;
  startIndex: number;
};

/** Swipe between days; neighbouring pages shrink and fade as they slide in. */
function DayPager({ tripId, days, entries, startIndex }: DayPagerProps) {
  const { width } = useWindowDimensions();
  const listRef = useRef<Animated.FlatList<DiaryDay>>(null);
  const [index, setIndex] = useState(startIndex);
  const scrollX = useSharedValue(startIndex * width);
  const current = days[index];

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.set(event.contentOffset.x);
    },
    onMomentumEnd: (event) => {
      scheduleOnRN(setIndex, Math.round(event.contentOffset.x / width));
    },
  });

  const goTo = (next: number) => {
    if (next < 0 || next >= days.length) return;
    selectionFeedback();
    setIndex(next);
    listRef.current?.scrollToIndex({ index: next, animated: true });
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View className="flex-row items-center justify-between px-4 pb-2">
        <IconButton
          icon="chevron-back"
          variant="soft"
          accessibilityLabel={t.previousDay}
          disabled={index === 0}
          onPress={() => goTo(index - 1)}
        />
        {current ? (
          <View className="items-center" accessible accessibilityRole="header">
            <Text variant="label" tone="accent">
              {t.dayOf(current.dayNumber, days.length)}
            </Text>
            <Text variant="caption" tone="muted">
              {formatDay(current.date)}
            </Text>
          </View>
        ) : null}
        <IconButton
          icon="chevron-forward"
          variant="soft"
          accessibilityLabel={t.nextDay}
          disabled={index >= days.length - 1}
          onPress={() => goTo(index + 1)}
        />
      </View>
      <Animated.FlatList
        ref={listRef}
        data={days}
        keyExtractor={(day) => day.date}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={startIndex}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        // Only the visible day and its neighbours are mounted.
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item, index: pageIndex }) => (
          <PageTransition scrollX={scrollX} index={pageIndex} width={width}>
            <DayPage tripId={tripId} day={item} entries={entries} width={width} />
          </PageTransition>
        )}
      />
    </KeyboardAvoidingView>
  );
}

type PageTransitionProps = {
  scrollX: SharedValue<number>;
  index: number;
  width: number;
  children: React.ReactNode;
};

function PageTransition({ scrollX, index, width, children }: PageTransitionProps) {
  const reduceMotion = useReducedMotion();
  const style = useAnimatedStyle(() => {
    if (reduceMotion) return {};
    // -1 = page is one screen to the left, 0 = centred, 1 = one screen to the right.
    const position = (scrollX.get() - index * width) / width;
    const range = [-1, 0, 1];
    return {
      opacity: interpolate(position, range, [0.5, 1, 0.5], Extrapolation.CLAMP),
      transform: [
        { scale: interpolate(position, range, [0.92, 1, 0.92], Extrapolation.CLAMP) },
        { translateY: interpolate(position, range, [24, 0, 24], Extrapolation.CLAMP) },
      ],
    };
  });
  return <Animated.View style={[{ width, flex: 1 }, style]}>{children}</Animated.View>;
}
