import { Image } from 'expo-image';
import { router } from 'expo-router';
import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Card,
  EmptyState,
  fonts,
  Icon,
  IconButton,
  PressableScale,
  Skeleton,
  Text,
  useTheme,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { categoryInfo } from '../expenses/categories';
import { BarList } from '../expenses/components/BarList';
import { formatMoney } from '../expenses/money';
import { summarize } from '../expenses/totals';
import type { Expense } from '../expenses/types';
import { isMapSupported } from '../map/support';
import { useMediaUrls } from '../media/api';
import type { MediaItem } from '../media/types';
import { useTrip } from '../trips/api';
import { dayNumber, formatDate, formatDay, formatTime, toISODate } from '../trips/dates';
import type { Trip } from '../trips/types';
import { useStoryExpenses, useStoryMedia, useStorySteps } from './api';
import { EndCard } from './components/EndCard';
import { tripStats } from './stats';
import { mappableSteps, type StoryStep } from './types';

const TripMap = lazy(() =>
  import('../map/TripMap').then((module) => ({ default: module.TripMap })),
);

const t = strings.story;
const GALLERY_LIMIT = 24;

export function StoryScreen({ tripId }: { tripId: string }) {
  const trip = useTrip(tripId);
  const steps = useStorySteps(tripId);
  const media = useStoryMedia(tripId);
  const expenses = useStoryExpenses(tripId);

  if (trip.isLoading || steps.isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
        <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={360} radius={24} />
          <Skeleton height={24} width="60%" />
          <Skeleton height={160} radius={16} />
        </View>
      </SafeAreaView>
    );
  }

  if (!trip.data || trip.isError || steps.isError) {
    return (
      <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
        <View className="px-4 pt-2">
          <IconButton
            icon="chevron-back"
            variant="plain"
            accessibilityLabel={t.back}
            onPress={() => router.back()}
          />
        </View>
        <EmptyState
          icon="book-outline"
          title={trip.data ? t.loadError : t.notFound}
          actionLabel={t.retry}
          onAction={() => {
            void trip.refetch();
            void steps.refetch();
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <Story
      trip={trip.data}
      steps={steps.data ?? []}
      photos={media.data ?? []}
      expenses={expenses.data ?? []}
    />
  );
}

type StoryProps = { trip: Trip; steps: StoryStep[]; photos: MediaItem[]; expenses: Expense[] };

function Story({ trip, steps, photos, expenses }: StoryProps) {
  const { colors } = useTheme();
  const { session } = useAuth();
  const isMine = session?.user.id === trip.owner_id;
  const stats = useMemo(() => tripStats(trip, steps, toISODate(new Date())), [trip, steps]);
  const mapSteps = useMemo(() => mappableSteps(steps), [steps]);
  const gallery = photos.slice(0, GALLERY_LIMIT);
  // Hero: the trip's first photo. Grid and hero share one URL request.
  const urls = useMediaUrls(gallery);
  const cover = gallery[0];
  const coverUrl = cover ? urls.data?.[cover.id]?.['md.jpg'] : undefined;

  const openReplay = () =>
    router.push({ pathname: '/trips/[tripId]/replay', params: { tripId: trip.id } });

  return (
    <View className="flex-1 bg-canvas">
      <ScrollView contentContainerClassName="pb-16">
        <Hero trip={trip} coverUrl={coverUrl} onReplay={steps.length ? openReplay : undefined} />

        <View className="gap-8 px-5 pt-6">
          <View className="flex-row flex-wrap justify-center gap-2">
            <StatChip icon="calendar-outline" label={t.days(stats.days)} />
            {stats.countries > 0 ? (
              <StatChip icon="flag-outline" label={t.countries(stats.countries)} />
            ) : null}
            <StatChip icon="location-outline" label={t.places(stats.places)} />
          </View>

          {trip.description ? (
            <Section title={t.blogTitle}>
              <Text style={{ fontFamily: fonts.serifRegular, fontSize: 18, lineHeight: 28 }}>
                {trip.description}
              </Text>
            </Section>
          ) : null}

          {mapSteps.length > 0 ? (
            <Section title={t.mapTitle}>
              <View className="h-72 overflow-hidden rounded-xl bg-surface-muted">
                {isMapSupported ? (
                  <Suspense fallback={null}>
                    <TripMap
                      steps={mapSteps}
                      tripStart={trip.start_date}
                      selectedId={null}
                      onSelect={() => undefined}
                    />
                  </Suspense>
                ) : (
                  <View className="flex-1 items-center justify-center gap-2 px-6">
                    <Icon name="map-outline" size={28} color={colors.inkMuted} />
                    <Text variant="caption" tone="muted" className="text-center">
                      {t.mapInDevBuild}
                    </Text>
                  </View>
                )}
              </View>
            </Section>
          ) : null}

          {steps.length > 0 ? (
            <Section title={t.timelineTitle}>
              <StoryTimeline steps={steps} tripStart={trip.start_date} />
            </Section>
          ) : (
            <EmptyState icon="footsteps-outline" title={t.noStepsTitle} message={t.noStepsBody} />
          )}

          {gallery.length > 0 ? (
            <Section title={t.galleryTitle}>
              <PhotoGrid photos={gallery} urls={urls.data} more={photos.length - gallery.length} />
            </Section>
          ) : null}

          {expenses.length > 0 ? (
            <Section title={t.expensesTitle}>
              <StoryExpenses expenses={expenses} days={stats.days} isMine={isMine} />
            </Section>
          ) : null}

          {steps.length > 0 ? (
            <EndCard tripTitle={trip.title} stats={stats}>
              <Button label={t.replay} variant="secondary" fullWidth onPress={openReplay} />
            </EndCard>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function Hero({
  trip,
  coverUrl,
  onReplay,
}: {
  trip: Trip;
  coverUrl?: string;
  onReplay?: () => void;
}) {
  const { colors } = useTheme();
  const dates = t.dates(
    formatDate(trip.start_date),
    trip.end_date ? formatDate(trip.end_date) : null,
  );

  return (
    <View className="h-[440px] justify-end bg-accent-soft">
      {coverUrl ? (
        <Image
          source={coverUrl}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={400}
          accessible={false}
        />
      ) : null}
      {/* 66 = 40% alpha on the scrim: keeps white text readable on any photo. */}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: coverUrl ? `${colors.scrim}66` : 'transparent' },
        ]}
      />
      <SafeAreaView edges={['top']} style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View className="px-4 pt-2">
          <IconButton
            icon="chevron-back"
            variant="soft"
            accessibilityLabel={t.back}
            onPress={() => router.back()}
          />
        </View>
      </SafeAreaView>
      <View className="gap-2 px-6 pb-8">
        <Text variant="display" tone={coverUrl ? 'inverse' : 'default'}>
          {trip.title}
        </Text>
        <Text variant="label" tone={coverUrl ? 'inverse' : 'muted'}>
          {dates}
        </Text>
        {onReplay ? (
          <View className="mt-3">
            <Button label={t.replay} onPress={onReplay} accessibilityHint={t.replayLabel} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function StatChip({
  icon,
  label,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-accent-soft px-3.5 py-2">
      <Icon name={icon} size={16} color={colors.accent} />
      <Text variant="label" tone="accent">
        {label}
      </Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <Text variant="title">{title}</Text>
      {children}
    </View>
  );
}

/** Day headers with their places; hidden places show without a name. */
function StoryTimeline({ steps, tripStart }: { steps: StoryStep[]; tripStart: string }) {
  const days = useMemo(() => {
    const groups: { date: string; steps: StoryStep[] }[] = [];
    for (const step of steps) {
      const date = toISODate(new Date(step.arrivedAt));
      const last = groups[groups.length - 1];
      if (last?.date === date) last.steps.push(step);
      else groups.push({ date, steps: [step] });
    }
    return groups;
  }, [steps]);

  return (
    <View className="gap-5">
      {days.map((day) => (
        <View key={day.date} className="gap-2">
          <Text variant="label" tone="accent">
            {`${t.dayLabel(dayNumber(tripStart, day.date))} · ${formatDay(day.date)}`}
          </Text>
          {day.steps.map((step) => (
            <View key={step.id} className="flex-row gap-3">
              <View className="items-center pt-1.5">
                <View className="h-2.5 w-2.5 rounded-full bg-accent" />
                <View className="mt-1 w-0.5 flex-1 bg-line" />
              </View>
              <View className="flex-1 gap-0.5 pb-2">
                <View className="flex-row items-baseline justify-between gap-2">
                  <Text variant="bodyStrong" className="flex-1">
                    {step.title ?? step.placeName ?? t.hiddenPlace}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {formatTime(new Date(step.arrivedAt))}
                  </Text>
                </View>
                {step.title && step.placeName ? (
                  <Text variant="caption" tone="muted">
                    {step.placeName}
                  </Text>
                ) : null}
                {step.story ? (
                  <Text tone="muted" className="mt-1">
                    {step.story}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

type PhotoGridProps = {
  photos: MediaItem[];
  urls: Record<string, Record<string, string>> | undefined;
  more: number;
};

/** Three columns of small (400px) photos; tap opens the full viewer. */
function PhotoGrid({ photos, urls, more }: PhotoGridProps) {
  return (
    <View className="flex-row flex-wrap" style={{ marginHorizontal: -2 }}>
      {photos.map((photo, index) => {
        const url = urls?.[photo.id]?.['sm.jpg'];
        const isLast = index === photos.length - 1 && more > 0;
        return (
          <View key={photo.id} style={{ width: '33.333%', padding: 2 }}>
            <PressableScale
              haptic={false}
              accessibilityRole="imagebutton"
              accessibilityLabel={photo.caption ?? t.galleryTitle}
              onPress={() =>
                router.push({ pathname: '/media/[mediaId]', params: { mediaId: photo.id } })
              }
              className="overflow-hidden rounded-md bg-surface-muted"
              style={{ aspectRatio: 1 }}
            >
              {url ? (
                <Image
                  source={url}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={200}
                />
              ) : null}
              {isLast ? (
                <View
                  style={StyleSheet.absoluteFill}
                  className="items-center justify-center bg-black/50"
                >
                  <Text variant="heading" tone="inverse">
                    {t.moreCount(more)}
                  </Text>
                </View>
              ) : null}
            </PressableScale>
          </View>
        );
      })}
    </View>
  );
}

/** Totals of the expenses the traveller shared, in their home currency. */
function StoryExpenses({
  expenses,
  days,
  isMine,
}: {
  expenses: Expense[];
  days: number;
  isMine: boolean;
}) {
  const summary = useMemo(() => {
    // The traveller's home currency: the one most of their converted expenses use.
    const counts = new Map<string, number>();
    for (const e of expenses)
      if (e.amountHome !== null) counts.set(e.homeCurrency, (counts.get(e.homeCurrency) ?? 0) + 1);
    const home = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return home ? summarize(expenses, [], home, days) : null;
  }, [expenses, days]);

  if (!summary || summary.total === 0) return null;

  return (
    <Card>
      <View className="gap-4">
        <View className="gap-0.5">
          <Text variant="display">{formatMoney(summary.total, summary.homeCurrency)}</Text>
          <Text variant="caption" tone="muted">
            {`${strings.expenses.averagePerDay}: ${formatMoney(summary.averagePerDay, summary.homeCurrency)}`}
          </Text>
        </View>
        <BarList
          total={summary.total}
          currency={summary.homeCurrency}
          items={summary.perCategory.map(({ key, total }) => {
            const info = categoryInfo(key);
            return { key, label: info.label, icon: info.icon, total };
          })}
        />
        {!isMine ? (
          <Text variant="caption" tone="muted">
            {t.expensesShared}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
