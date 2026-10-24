import type { FeatureCollection } from 'geojson';
import { useMemo, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Skeleton,
  Text,
  palette,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import countriesJson from '../../../assets/geo/countries-110m.json';
import { useDiaryEntries } from '../diary/api';
import { useHomeCurrency } from '../expenses/api';
import { useMediaUrls } from '../media/api';
import { useStoryExpenses, useStoryMedia, useStorySteps } from '../story/api';
import { useTrip } from '../trips/api';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { toISODate } from '../trips/dates';
import { bookFileName, bookHtml } from './html';
import { bookPhotoIds, buildBook, PHOTOS_PER_DAY_CHOICES } from './layout';
import { loadBookImages } from './photos';
import { exportBook } from './print';
import { routeMapSvg } from './routeMap';
import type { BookOptions } from './types';

const b = strings.book;
const countries = countriesJson as FeatureCollection;
const light = palette.light;
const mapColors = {
  land: light.surface,
  visited: light.accentSoft,
  border: light.line,
  route: light.accent,
  dot: light.surface,
};

type Progress = { stage: 'photos'; done: number; total: number } | { stage: 'render' } | null;

export function TravelBookScreen({ tripId }: { tripId: string }) {
  const { colors } = useTheme();
  const toast = useToast();
  const trip = useTrip(tripId);
  const steps = useStorySteps(tripId);
  const media = useStoryMedia(tripId);
  const diary = useDiaryEntries(tripId);
  const expenses = useStoryExpenses(tripId);
  const homeCurrency = useHomeCurrency();
  const [options, setOptions] = useState<BookOptions>({
    photosPerDay: 4,
    includeDiary: true,
    includeExpenses: false,
  });
  const [progress, setProgress] = useState<Progress>(null);

  const book = useMemo(
    () =>
      trip.data && steps.data && media.data
        ? buildBook(
            {
              trip: trip.data,
              steps: steps.data,
              photos: media.data,
              diary: diary.data,
              expenses: expenses.data ?? [],
              homeCurrency: homeCurrency.data ?? '',
              today: toISODate(new Date()),
            },
            options,
          )
        : null,
    [trip.data, steps.data, media.data, diary.data, expenses.data, homeCurrency.data, options],
  );
  const photoIds = useMemo(() => (book ? bookPhotoIds(book) : []), [book]);
  const photoItems = useMemo(
    () => (media.data ?? []).filter((item) => photoIds.includes(item.id)),
    [media.data, photoIds],
  );
  const urls = useMediaUrls(photoItems);

  const loading = trip.isPending || steps.isPending || media.isPending;
  const failed = trip.isError || steps.isError || media.isError;
  const busy = progress !== null;

  const create = async () => {
    if (!book) return;
    try {
      const { images, failed: skipped } = await loadBookImages(
        photoIds,
        urls.data ?? {},
        book.cover?.id ?? null,
        (done, total) => setProgress({ stage: 'photos', done, total }),
      );
      setProgress({ stage: 'render' });
      const map = routeMapSvg(book.route, countries, book.countryCodes, mapColors);
      const shared = await exportBook(bookHtml(book, images, map), bookFileName(book.title));
      if (skipped > 0) toast.show({ message: b.photosSkipped(skipped) });
      else if (!shared) toast.show({ message: b.shareUnavailable, type: 'error' });
      else toast.show({ message: b.done, type: 'success' });
    } catch {
      toast.show({ message: b.failed, type: 'error' });
    } finally {
      setProgress(null);
    }
  };

  const toggle = (label: string, hint: string, value: boolean, onChange: (v: boolean) => void) => (
    <View className="flex-row items-center gap-4">
      <View className="flex-1 gap-0.5">
        <Text variant="bodyStrong">{label}</Text>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        onValueChange={onChange}
        disabled={busy}
        trackColor={{ true: colors.accent }}
      />
    </View>
  );

  let content;
  if (loading) {
    content = (
      <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={24} />
        <Skeleton height={120} />
        <Skeleton height={52} />
      </View>
    );
  } else if (failed || !book) {
    content = (
      <EmptyState
        icon="cloud-offline-outline"
        title={b.loadError}
        actionLabel={b.retry}
        onAction={() => {
          void trip.refetch();
          void steps.refetch();
          void media.refetch();
        }}
      />
    );
  } else if (book.days.length === 0) {
    content = <EmptyState icon="book-outline" title={b.emptyTitle} message={b.emptyBody} />;
  } else {
    const photoCount = book.days.reduce((sum, day) => sum + day.photos.length, 0);
    content = (
      <ScrollView contentContainerClassName="gap-6 px-6 pb-10 pt-2">
        <View className="gap-2">
          <Text variant="display">{book.title}</Text>
          <Text tone="muted">{b.intro}</Text>
          <Text variant="caption" tone="accent">
            {b.summary(book.days.length, photoCount)}
          </Text>
        </View>

        <View className="gap-2">
          <Text variant="label">{b.photosPerDay}</Text>
          <View className="flex-row flex-wrap gap-2">
            {PHOTOS_PER_DAY_CHOICES.map((n) => (
              <Chip
                key={n}
                label={n === 0 ? b.noPhotos : String(n)}
                selected={options.photosPerDay === n}
                onPress={busy ? undefined : () => setOptions({ ...options, photosPerDay: n })}
              />
            ))}
          </View>
        </View>

        {toggle(b.includeDiary, b.includeDiaryHint, options.includeDiary, (includeDiary) =>
          setOptions({ ...options, includeDiary }),
        )}
        {(expenses.data?.length ?? 0) > 0
          ? toggle(
              b.includeExpenses,
              b.includeExpensesHint,
              options.includeExpenses,
              (includeExpenses) => setOptions({ ...options, includeExpenses }),
            )
          : null}

        <Card>
          <View className="flex-row gap-3">
            <Icon name="lock-closed-outline" color={colors.accent} />
            <Text variant="caption" tone="muted" className="flex-1">
              {b.privacyNote}
            </Text>
          </View>
        </Card>

        <View className="gap-2">
          <Button
            label={b.create}
            icon="book-outline"
            size="lg"
            fullWidth
            loading={busy}
            disabled={photoIds.length > 0 && urls.isPending}
            onPress={() => void create()}
          />
          {progress ? (
            <Text
              variant="caption"
              tone="muted"
              className="text-center"
              accessibilityLiveRegion="polite"
            >
              {progress.stage === 'photos'
                ? b.loadingPhotos(progress.done, progress.total)
                : b.rendering}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="back" leadingLabel={b.back} title={b.title} />
      {content}
    </SafeAreaView>
  );
}
