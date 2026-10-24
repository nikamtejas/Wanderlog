import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import Head from 'expo-router/head';
import { useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  useTheme,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { formatMoney } from '../expenses/money';
import { dayColor } from '../map/geojson';
import { formatDate, formatDay } from '../trips/dates';
import { shareConfig, useSharedTrip } from './api';
import { ShareMap } from './components/ShareMap';
import {
  coverPhoto,
  expenseTotals,
  groupSharedTrip,
  mappableSteps,
  ownerName,
  publicPhotoUrl,
  shareMeta,
  sharePagePath,
  shareStats,
  type SharedDay,
} from './logic';
import type { SharedPhoto, SharedTrip } from './types';

const s = strings.share;
const MAX_WIDTH = 720;

type Row =
  | { type: 'intro' }
  | { type: 'map' }
  | { type: 'timeline-title' }
  | { type: 'day'; day: SharedDay }
  | { type: 'expenses' }
  | { type: 'footer' };

/**
 * The public trip page behind a share link: works signed out, on web and in the app.
 * Everything comes from share_trip, which already filtered and blurred it for strangers.
 */
export function ShareTripScreen({ token }: { token: string }) {
  const shared = useSharedTrip(token);
  const signedIn = useAuth().session !== null;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {router.canGoBack() || signedIn ? (
        <View className="px-4 pt-2">
          <IconButton
            icon="chevron-back"
            variant="plain"
            accessibilityLabel={strings.social.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
        </View>
      ) : null}
      {shared.isPending ? (
        <Centered>
          <View className="gap-4 pt-6" accessible accessibilityLabel={s.loading}>
            <Skeleton height={280} radius={24} />
            <Skeleton height={40} width="70%" />
            <Skeleton height={18} width="45%" />
          </View>
        </Centered>
      ) : shared.data ? (
        <SharedTripBody token={token} doc={shared.data} />
      ) : shared.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={s.loadError}
          actionLabel={s.retry}
          onAction={() => void shared.refetch()}
        />
      ) : (
        <>
          <Head>
            <title>{s.unavailableTitle}</title>
          </Head>
          <EmptyState icon="link-outline" title={s.unavailableTitle} message={s.unavailableBody} />
        </>
      )}
    </SafeAreaView>
  );
}

function SharedTripBody({ token, doc }: { token: string; doc: SharedTrip }) {
  const days = useMemo(() => groupSharedTrip(doc), [doc]);
  const mapSteps = useMemo(() => mappableSteps(doc), [doc]);
  const meta = shareMeta(
    doc,
    `${shareConfig.siteUrl}${sharePagePath(token)}`,
    shareConfig.mediaUrl,
  );

  const rows = useMemo<Row[]>(
    () => [
      { type: 'intro' },
      ...(mapSteps.length > 0 ? [{ type: 'map' } as const] : []),
      { type: 'timeline-title' },
      ...days.map((day) => ({ type: 'day', day }) as const),
      ...(doc.expenses && doc.expenses.length > 0 ? [{ type: 'expenses' } as const] : []),
      { type: 'footer' },
    ],
    [days, mapSteps.length, doc.expenses],
  );

  return (
    <>
      <Head>
        <title>{meta.title}</title>
        <meta name="description" content={meta.description} />
        <meta property="og:title" content={meta.title} />
        <meta property="og:description" content={meta.description} />
        {meta.imageUrl ? <meta property="og:image" content={meta.imageUrl} /> : null}
        <meta name="robots" content="noindex" />
      </Head>
      <FlashList
        data={rows}
        keyExtractor={(row) => (row.type === 'day' ? row.day.date : row.type)}
        getItemType={(row) => row.type}
        contentContainerStyle={{ paddingBottom: 48 }}
        renderItem={({ item }) => (
          <Centered>
            {item.type === 'intro' ? (
              <Intro doc={doc} />
            ) : item.type === 'map' ? (
              <View className="gap-3 pb-10">
                <Text variant="heading">{s.mapTitle}</Text>
                <View className="h-80 overflow-hidden rounded-xl bg-surface-muted">
                  <ShareMap steps={mapSteps} tripStart={doc.trip.startDate} />
                </View>
              </View>
            ) : item.type === 'timeline-title' ? (
              <View className="pb-4">
                <Text variant="title">{s.timelineTitle}</Text>
                {days.length === 0 ? (
                  <Text tone="muted" className="pt-2">
                    {s.noSteps}
                  </Text>
                ) : null}
              </View>
            ) : item.type === 'day' ? (
              <Day day={item.day} />
            ) : item.type === 'expenses' ? (
              <Expenses doc={doc} />
            ) : (
              <Footer />
            )}
          </Centered>
        )}
      />
    </>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <View className="w-full self-center px-6" style={{ maxWidth: MAX_WIDTH }}>
      {children}
    </View>
  );
}

function Intro({ doc }: { doc: SharedTrip }) {
  const stats = shareStats(doc);
  const cover = coverPhoto(doc);
  const name = ownerName(doc.owner);
  const dates = strings.trips.dateRange(
    formatDate(doc.trip.startDate),
    doc.trip.endDate ? formatDate(doc.trip.endDate) : null,
  );

  return (
    <View className="gap-5 pb-10 pt-2">
      {cover && shareConfig.mediaUrl ? (
        <Image
          source={publicPhotoUrl(shareConfig.mediaUrl, cover.objectKey, 'md.jpg')}
          contentFit="cover"
          transition={250}
          accessibilityLabel={cover.caption ?? doc.trip.title}
          className="rounded-xl"
          style={styles.hero}
        />
      ) : null}
      <View className="gap-2">
        <Text variant="display">{doc.trip.title}</Text>
        <View className="flex-row items-center gap-2">
          <Avatar name={name} uri={doc.owner.avatarUrl} size="sm" />
          <Text tone="muted" className="shrink">
            {s.by(name)} · {dates}
          </Text>
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Chip label={s.stats.days(stats.days)} icon="calendar-outline" />
        <Chip label={s.stats.steps(stats.steps)} icon="location-outline" />
        {stats.countries > 0 ? (
          <Chip label={s.stats.countries(stats.countries)} icon="flag-outline" />
        ) : null}
        {stats.photos > 0 ? (
          <Chip label={s.stats.photos(stats.photos)} icon="images-outline" />
        ) : null}
      </View>
      {doc.trip.description ? <Text>{doc.trip.description}</Text> : null}
    </View>
  );
}

function Day({ day }: { day: SharedDay }) {
  const { colors } = useTheme();
  return (
    <View className="gap-5 pb-10">
      <View className="flex-row items-center gap-3">
        <View
          className="h-3 w-3 rounded-full"
          style={{ backgroundColor: dayColor(day.dayNumber) }}
        />
        <Text variant="heading" className="shrink">
          {s.dayTitle(day.dayNumber)}
          {day.title ? ` · ${day.title}` : ''}
        </Text>
        <Text variant="caption" tone="muted">
          {formatDay(day.date)}
        </Text>
      </View>
      {day.steps.map((step) => (
        <View key={step.id} className="gap-3 border-l-2 border-line pl-4">
          <View className="gap-0.5">
            <Text variant="bodyStrong">
              {step.title?.trim() || step.placeName || s.placeHidden}
            </Text>
            {step.placeName && step.title?.trim() ? (
              <View className="flex-row items-center gap-1">
                <Icon name="location-outline" size={14} color={colors.inkMuted} />
                <Text variant="caption" tone="muted" className="shrink">
                  {step.placeName}
                </Text>
              </View>
            ) : null}
          </View>
          {step.photos.length > 0 && shareConfig.mediaUrl ? (
            <Photos photos={step.photos} place={step.placeName ?? step.title ?? ''} />
          ) : null}
          {step.story ? <Text selectable>{step.story}</Text> : null}
        </View>
      ))}
    </View>
  );
}

function Photos({ photos, place }: { photos: SharedPhoto[]; place: string }) {
  const only = photos.length === 1 ? photos[0] : undefined;
  if (only) {
    return (
      <Image
        source={publicPhotoUrl(shareConfig.mediaUrl, only.objectKey, 'md.jpg')}
        contentFit="cover"
        transition={200}
        accessibilityLabel={only.caption ?? s.photoAlt(place)}
        className="rounded-lg"
        style={{
          width: '100%',
          aspectRatio: only.width && only.height ? Math.max(0.8, only.width / only.height) : 4 / 3,
        }}
      />
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {photos.map((photo) => (
        <Image
          key={photo.id}
          source={publicPhotoUrl(shareConfig.mediaUrl, photo.objectKey, 'sm.jpg')}
          contentFit="cover"
          transition={200}
          accessibilityLabel={photo.caption ?? s.photoAlt(place)}
          className="rounded-lg"
          style={styles.thumb}
        />
      ))}
    </ScrollView>
  );
}

function Expenses({ doc }: { doc: SharedTrip }) {
  const expenses = doc.expenses ?? [];
  const totals = expenseTotals(expenses);
  return (
    <View className="pb-10">
      <Card>
        <View className="gap-4">
          <Text variant="heading">{s.expensesTitle}</Text>
          {totals.map(([currency, total]) => (
            <View key={currency} className="flex-row items-baseline justify-between">
              <Text tone="muted">{s.expensesTotal}</Text>
              <Text variant="title">{formatMoney(total, currency)}</Text>
            </View>
          ))}
          <View className="gap-2 border-t border-line pt-3">
            {expenses.map((expense) => (
              <View key={expense.id} className="flex-row items-center justify-between gap-3">
                <Text className="flex-1" numberOfLines={1}>
                  {strings.expenses.categories[expense.category]}
                  {expense.note ? ` · ${expense.note}` : ''}
                </Text>
                <Text variant="label">{formatMoney(expense.amount, expense.currency)}</Text>
              </View>
            ))}
          </View>
        </View>
      </Card>
    </View>
  );
}

function Footer() {
  const signedIn = useAuth().session !== null;
  return (
    <View className="items-center gap-3 border-t border-line pt-8">
      <Text variant="caption" tone="muted">
        {s.madeWith}
      </Text>
      {signedIn ? null : (
        <Button label={s.getApp} variant="secondary" onPress={() => router.push('/welcome')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 4 / 3 },
  thumb: { width: 180, height: 180 },
});
