import { Image } from 'expo-image';
import { router } from 'expo-router';
import { lazy, Suspense, useEffect, useMemo, useReducer } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Button, EmptyState, IconButton, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { isMapSupported } from '../map/support';
import { useMediaUrls } from '../media/api';
import type { MediaItem } from '../media/types';
import { useTrip } from '../trips/api';
import { dayNumber, formatDay, formatTime, toISODate } from '../trips/dates';
import type { Trip } from '../trips/types';
import { useStoryMedia, useStorySteps } from './api';
import { EndCard } from './components/EndCard';
import { initialReplay, isEndCard, replayReducer, STOP_MS } from './replay';
import { tripStats } from './stats';
import { mappableSteps, type StoryStep } from './types';

const ReplayMap = lazy(() =>
  import('./components/ReplayMap').then((module) => ({ default: module.ReplayMap })),
);

const t = strings.story;

export function ReplayScreen({ tripId }: { tripId: string }) {
  const trip = useTrip(tripId);
  const steps = useStorySteps(tripId);
  const media = useStoryMedia(tripId);

  if (trip.isLoading || steps.isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-canvas px-6" edges={['top', 'bottom']}>
        <View
          className="flex-1 justify-end gap-4 pb-6"
          accessible
          accessibilityLabel={strings.ui.loading}
        >
          <Skeleton height={220} radius={24} />
          <Skeleton height={56} radius={28} />
        </View>
      </SafeAreaView>
    );
  }

  if (!trip.data || steps.isError || !steps.data?.length) {
    return (
      <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
        <View className="items-end px-4 pt-2">
          <IconButton
            icon="close"
            variant="plain"
            accessibilityLabel={t.close}
            onPress={() => router.back()}
          />
        </View>
        <EmptyState
          icon="play-circle-outline"
          title={steps.isError ? t.loadError : !trip.data ? t.notFound : t.noStepsTitle}
          message={steps.data?.length === 0 ? t.noStepsBody : undefined}
          actionLabel={steps.isError ? t.retry : undefined}
          onAction={steps.isError ? () => void steps.refetch() : undefined}
        />
      </SafeAreaView>
    );
  }

  return <Player trip={trip.data} steps={steps.data} photos={media.data ?? []} />;
}

type PlayerProps = { trip: Trip; steps: StoryStep[]; photos: MediaItem[] };

function Player({ trip, steps, photos }: PlayerProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [state, dispatch] = useReducer(replayReducer, steps.length, initialReplay);
  const current = steps[state.index];
  const atEnd = isEndCard(state);
  const mapSteps = useMemo(() => mappableSteps(steps), [steps]);
  const stats = useMemo(() => tripStats(trip, steps, toISODate(new Date())), [trip, steps]);

  // One photo per step (the first one), loaded at the medium size.
  const photoByStep = useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const photo of photos)
      if (photo.stepId && !map.has(photo.stepId)) map.set(photo.stepId, photo);
    return map;
  }, [photos]);
  const stepPhotos = useMemo(() => [...photoByStep.values()], [photoByStep]);
  const urls = useMediaUrls(stepPhotos);
  const photo = current ? photoByStep.get(current.id) : undefined;
  const photoUrl = photo ? urls.data?.[photo.id]?.['md.jpg'] : undefined;

  // Progress of the current stop, 0→1. Pausing freezes it; playing continues from there.
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(0);
  }, [state.index, progress]);
  useEffect(() => {
    if (!state.playing || atEnd) {
      cancelAnimation(progress);
      return;
    }
    const remaining = (1 - progress.get()) * STOP_MS;
    progress.set(
      withTiming(1, { duration: remaining, easing: Easing.linear }, (finished) => {
        if (finished) scheduleOnRN(dispatch, { type: 'next' });
      }),
    );
    return () => cancelAnimation(progress);
  }, [state.playing, state.index, atEnd, progress]);
  // Each stop owns one equal segment of the bar; the current one fills as it plays.
  const segment = 100 / steps.length;
  const progressStyle = useAnimatedStyle(() => ({ width: `${progress.get() * segment}%` }));

  return (
    <View className="flex-1 bg-canvas">
      {isMapSupported && mapSteps.length > 0 ? (
        <Suspense fallback={null}>
          <ReplayMap
            steps={mapSteps}
            tripStart={trip.start_date}
            activeId={atEnd ? null : (current?.id ?? null)}
          />
        </Suspense>
      ) : (
        // Expo Go and web: no map, a calm backdrop with the day number instead.
        <View
          style={StyleSheet.absoluteFill}
          className="items-center justify-center bg-accent-soft"
        >
          {current ? (
            <Text
              variant="display"
              tone="accent"
              style={{ fontSize: 120, lineHeight: 130 }}
              className="opacity-30"
            >
              {dayNumber(trip.start_date, toISODate(new Date(current.arrivedAt)))}
            </Text>
          ) : null}
        </View>
      )}

      <SafeAreaView
        className="flex-1 justify-between"
        edges={['top', 'bottom']}
        pointerEvents="box-none"
      >
        <View className="gap-3 px-4 pt-2">
          <View className="flex-row items-center justify-between">
            <View className="rounded-full bg-surface px-3 py-1.5">
              <Text variant="label" numberOfLines={1}>
                {trip.title}
              </Text>
            </View>
            <IconButton
              icon="close"
              variant="soft"
              accessibilityLabel={t.close}
              onPress={() => router.back()}
            />
          </View>
          {!atEnd ? (
            <View
              className="h-1.5 overflow-hidden rounded-full bg-surface/70"
              accessibilityRole="progressbar"
              accessibilityLabel={t.stopOf(state.index + 1, steps.length)}
            >
              <View
                className="h-full bg-accent"
                style={{ width: `${state.index * segment}%`, position: 'absolute' }}
              />
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    left: `${state.index * segment}%`,
                    height: '100%',
                  },
                  { backgroundColor: colors.accent },
                  progressStyle,
                ]}
              />
            </View>
          ) : null}
        </View>

        <View className="gap-3 px-4 pb-2">
          {atEnd ? (
            <EndCard tripTitle={trip.title} stats={stats}>
              <Button
                label={t.watchAgain}
                icon="refresh"
                variant="secondary"
                fullWidth
                onPress={() => dispatch({ type: 'restart' })}
              />
              <Button
                label={t.openStory}
                variant="ghost"
                fullWidth
                onPress={() =>
                  router.replace({ pathname: '/trips/[tripId]/story', params: { tripId: trip.id } })
                }
              />
            </EndCard>
          ) : current ? (
            <Animated.View
              key={current.id}
              entering={reduceMotion ? undefined : FadeInDown.duration(450).springify().damping(18)}
              exiting={reduceMotion ? undefined : FadeOut.duration(200)}
            >
              <StopCard
                step={current}
                index={state.index}
                total={steps.length}
                tripStart={trip.start_date}
                photoUrl={photoUrl}
              />
            </Animated.View>
          ) : null}

          {!atEnd ? (
            <View className="flex-row items-center justify-center gap-6">
              <IconButton
                icon="play-skip-back"
                variant="soft"
                accessibilityLabel={t.previous}
                disabled={state.index === 0}
                onPress={() => dispatch({ type: 'previous' })}
              />
              <IconButton
                icon={state.playing ? 'pause' : 'play'}
                variant="filled"
                accessibilityLabel={state.playing ? t.pause : t.play}
                onPress={() => dispatch({ type: 'toggle' })}
              />
              <IconButton
                icon="play-skip-forward"
                variant="soft"
                accessibilityLabel={t.next}
                onPress={() => dispatch({ type: 'next' })}
              />
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

type StopCardProps = {
  step: StoryStep;
  index: number;
  total: number;
  tripStart: string;
  photoUrl: string | undefined;
};

function StopCard({ step, index, total, tripStart, photoUrl }: StopCardProps) {
  const { shadows } = useTheme();
  const date = toISODate(new Date(step.arrivedAt));
  const place = step.title ?? step.placeName ?? t.hiddenPlace;
  const subtitle = step.title && step.placeName ? step.placeName : null;

  return (
    <View className="overflow-hidden rounded-xl bg-surface" style={{ boxShadow: shadows.lg }}>
      {photoUrl ? (
        <Image
          source={photoUrl}
          style={{ width: '100%', aspectRatio: 16 / 10 }}
          contentFit="cover"
          transition={300}
          accessibilityLabel={t.photoOf(place)}
        />
      ) : null}
      <View className="gap-1 px-5 py-4" accessible accessibilityLiveRegion="polite">
        <Text variant="caption" tone="accent">
          {`${t.dayLabel(dayNumber(tripStart, date))} · ${formatDay(date)} · ${formatTime(new Date(step.arrivedAt))} · ${t.stopOf(index + 1, total)}`}
        </Text>
        <Text variant="title" numberOfLines={2}>
          {place}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
        {step.story ? (
          <Text tone="muted" numberOfLines={photoUrl ? 3 : 6} className="mt-1">
            {step.story}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
