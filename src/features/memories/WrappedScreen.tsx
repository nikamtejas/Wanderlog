import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, EmptyState, Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { pickSpread } from '../book/layout';
import { useMediaUrls } from '../media/api';
import { isCountryCode } from '../onboarding/countries';
import { useFootprint } from '../profiles/api';
import { formatKm } from '../story/stats';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useMyTrips, useYearPhotos } from './api';
import { EARTH_KM } from './milestones';
import { buildWrapped, todayISO, wrappedYears, type Wrapped } from './wrapped';

const s = strings.memories;
const HIGHLIGHTS = 6;
const monthName = (month: number) =>
  new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2026, month, 1));
const countryName = (code: string) => (isCountryCode(code) ? strings.countries[code] : code);

/** My travel year as a few swipeable pages. */
export function WrappedScreen({ year: initialYear }: { year: number }) {
  const myId = useAuth().session?.user.id;
  const trips = useMyTrips();
  const footprint = useFootprint(myId ?? '');
  const [year, setYear] = useState(initialYear);
  const today = todayISO();
  const years = useMemo(() => wrappedYears(trips.data ?? [], today), [trips.data, today]);
  const wrapped = useMemo(
    () =>
      trips.data && footprint.data
        ? buildWrapped(year, trips.data, footprint.data.steps, today)
        : null,
    [trips.data, footprint.data, year, today],
  );

  let content;
  if (trips.isPending || footprint.isPending) {
    content = (
      <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={320} radius={24} />
      </View>
    );
  } else if (!wrapped) {
    content = (
      <EmptyState
        icon="cloud-offline-outline"
        title={s.wrappedLoadError}
        actionLabel={s.retry}
        onAction={() => {
          void trips.refetch();
          void footprint.refetch();
        }}
      />
    );
  } else if (wrapped.trips === 0) {
    content = <EmptyState icon="calendar-outline" title={s.wrappedEmpty(year)} />;
  } else {
    content = <Pages key={year} wrapped={wrapped} />;
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="back" leadingLabel={s.wrappedBack} title={s.wrappedYear(year)} />
      {years.length > 1 ? (
        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 px-6 pb-3"
          >
            {years.map((y) => (
              <Chip key={y} label={String(y)} selected={y === year} onPress={() => setYear(y)} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {content}
    </SafeAreaView>
  );
}

function Pages({ wrapped }: { wrapped: Wrapped }) {
  const { width } = useWindowDimensions();
  const photos = useYearPhotos(wrapped.year);
  const highlights = useMemo(() => pickSpread(photos.data ?? [], HIGHLIGHTS), [photos.data]);
  const urls = useMediaUrls(
    highlights.flatMap((p) => (p.objectKey ? [{ id: p.id, objectKey: p.objectKey }] : [])),
  );
  const [index, setIndex] = useState(0);

  const pages: { key: string; body: ReactNode }[] = [
    {
      key: 'intro',
      body: (
        <>
          <Text variant="display" className="text-center">
            {s.yourYear(wrapped.year)}
          </Text>
          <Text tone="muted" className="text-center">
            {s.yourYearBody}
          </Text>
          <Text variant="title" className="pt-6 text-center">
            {s.tripsAndDays(wrapped.trips, wrapped.days)}
          </Text>
        </>
      ),
    },
    {
      key: 'distance',
      body: (
        <>
          <Text variant="display" className="text-center">
            {s.distance(formatKm(wrapped.km))}
          </Text>
          <Text tone="muted" className="text-center">
            {s.distanceBody(wrapped.km / EARTH_KM)}
          </Text>
          <Text variant="heading" className="pt-6 text-center">
            {s.places(wrapped.places)}
          </Text>
          {wrapped.busiestMonth !== null ? (
            <Text tone="muted" className="text-center">
              {s.busiestMonth(monthName(wrapped.busiestMonth))}
            </Text>
          ) : null}
        </>
      ),
    },
    {
      key: 'countries',
      body: (
        <>
          <Text variant="display" className="text-center">
            {s.countriesTitle(wrapped.countries.length)}
          </Text>
          <View className="flex-row flex-wrap justify-center gap-2 pt-4">
            {wrapped.countries.map((code) => (
              <Chip key={code} label={countryName(code)} icon="flag-outline" />
            ))}
          </View>
        </>
      ),
    },
  ];
  if (wrapped.longestTrip) {
    const longest = wrapped.longestTrip;
    pages.push({
      key: 'longest',
      body: (
        <>
          <Text variant="label" tone="accent" className="text-center">
            {s.longestTrip}
          </Text>
          <Text variant="display" className="text-center">
            {longest.title}
          </Text>
          <Text variant="heading" tone="muted" className="text-center">
            {s.longestDays(longest.days)}
          </Text>
          <View className="pt-4">
            <Button
              label={strings.map.openTrip}
              variant="secondary"
              onPress={() =>
                router.push({ pathname: '/trips/[tripId]', params: { tripId: longest.id } })
              }
            />
          </View>
        </>
      ),
    });
  }
  const shown = highlights.filter((p) => urls.data?.[p.id]?.['sm.jpg']);
  if (shown.length > 0) {
    const size = (width - 48 - 16) / 3;
    pages.push({
      key: 'highlights',
      body: (
        <>
          <Text variant="title" className="pb-4 text-center">
            {s.highlights}
          </Text>
          <View className="flex-row flex-wrap justify-center gap-2">
            {shown.map((p) => (
              <Image
                key={p.id}
                source={{ uri: urls.data![p.id]!['md.jpg'] ?? urls.data![p.id]!['sm.jpg'] }}
                contentFit="cover"
                style={{ width: size, height: size, borderRadius: 12 }}
                accessibilityLabel={p.caption ?? undefined}
              />
            ))}
          </View>
        </>
      ),
    });
  }
  pages.push({
    key: 'end',
    body: (
      <>
        <Text variant="display" className="text-center">
          {s.seeYou(wrapped.year + 1)}
        </Text>
        <Text tone="muted" className="text-center">
          {s.seeYouBody}
        </Text>
      </>
    ),
  });

  return (
    <View className="flex-1">
      <FlatList
        data={pages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(page) => page.key}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
        renderItem={({ item, index: i }) => (
          <View style={{ width }} className="flex-1 px-6 pb-6">
            <View className="flex-1 justify-center gap-2 rounded-3xl bg-surface px-6">
              {i === index ? (
                <Animated.View entering={FadeInUp.duration(500)}>
                  <View className="gap-2">{item.body}</View>
                </Animated.View>
              ) : (
                <View className="gap-2">{item.body}</View>
              )}
            </View>
          </View>
        )}
      />
      <View className="flex-row justify-center gap-1.5 pb-4" accessibilityElementsHidden>
        {pages.map((page, i) => (
          <View
            key={page.key}
            className={`h-1.5 rounded-full ${i === index ? 'w-5 bg-accent' : 'w-1.5 bg-line'}`}
          />
        ))}
      </View>
    </View>
  );
}
