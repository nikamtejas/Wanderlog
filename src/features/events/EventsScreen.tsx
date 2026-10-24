import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { lazy, Suspense, useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Chip, EmptyState, IconButton, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { isMapSupported } from '../map/support';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { MAP_LIMIT, useDiscoverEvents, useMapEvents, useMyEvents } from './api';
import { EventCard } from './components/EventCard';
import { EventFilterBar, type FilterState } from './components/EventFilterBar';
import { presetWindow } from './discover';
import type { EventFilters, MapBox, TravelEvent } from './types';

// Loaded only when maps are supported, so Expo Go and web never evaluate the native module.
const EventsMap = lazy(() =>
  import('./EventsMap').then((module) => ({ default: module.EventsMap })),
);

const s = strings.events;
const WORLD: MapBox = { west: -180, south: -90, east: 180, north: 90 };

type Scope = 'discover' | 'yours';
type Mode = 'list' | 'map';

/** Discover events in a list or on the map (dev builds only), or see the ones I host or answered. */
export function EventsScreen({ initialView = 'list' }: { initialView?: Mode }) {
  const myId = useAuth().session?.user.id;
  const [scope, setScope] = useState<Scope>('discover');
  const [view, setView] = useState<Mode>(isMapSupported ? initialView : 'list');
  const [filterState, setFilterState] = useState<FilterState>({
    city: '',
    dates: 'any',
    kinds: [],
  });

  // Presets are whole days, so the window (and the query key) only changes at midnight.
  const filters = useMemo(
    (): EventFilters => ({
      ...presetWindow(filterState.dates),
      kinds: filterState.kinds,
      city: filterState.city,
    }),
    [filterState],
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader
        leading="back"
        leadingLabel={s.back}
        title={s.discoverTitle}
        trailing={
          <IconButton
            icon="add"
            variant="plain"
            accessibilityLabel={s.newEvent}
            onPress={() => router.push('/events/new')}
          />
        }
      />
      <View className="flex-row items-center justify-between gap-2 px-6 pb-3">
        <View className="flex-row gap-2">
          <Chip
            label={s.discover}
            selected={scope === 'discover'}
            onPress={() => setScope('discover')}
          />
          <Chip label={s.yours} selected={scope === 'yours'} onPress={() => setScope('yours')} />
        </View>
        {scope === 'discover' && isMapSupported ? (
          <View className="flex-row gap-2">
            <Chip
              label={s.listView}
              icon="list-outline"
              selected={view === 'list'}
              onPress={() => setView('list')}
            />
            <Chip
              label={s.mapView}
              icon="map-outline"
              selected={view === 'map'}
              onPress={() => setView('map')}
            />
          </View>
        ) : null}
      </View>

      {scope === 'yours' ? (
        <MyEvents myId={myId} />
      ) : view === 'map' ? (
        <>
          <View className="pb-3">
            <EventFilterBar value={filterState} onChange={setFilterState} showCity={false} />
          </View>
          <MapView filters={filters} myId={myId} />
        </>
      ) : (
        <DiscoverList
          filters={filters}
          myId={myId}
          header={
            <View className="-mx-6 pb-4">
              <EventFilterBar value={filterState} onChange={setFilterState} />
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

function Loading() {
  return (
    <View className="gap-3 px-6" accessible accessibilityLabel={strings.ui.loading}>
      <Skeleton height={110} />
      <Skeleton height={110} />
      <Skeleton height={110} />
    </View>
  );
}

type ListProps = {
  query: {
    data: { pages: TravelEvent[][] } | undefined;
    isPending: boolean;
    isError: boolean;
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => unknown;
    refetch: () => unknown;
  };
  myId: string | undefined;
  header?: ReactElement;
  empty: { title: string; body: string };
};

function EventList({ query, myId, header, empty }: ListProps) {
  const { colors } = useTheme();
  const events = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);

  return (
    <FlashList
      data={events}
      keyExtractor={(event) => event.id}
      contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
      ListHeaderComponent={header}
      ItemSeparatorComponent={() => <View className="h-3" />}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
      }}
      ListEmptyComponent={
        query.isPending ? (
          <View className="-mx-6">
            <Loading />
          </View>
        ) : query.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={s.discoverLoadError}
            actionLabel={s.retry}
            onAction={() => void query.refetch()}
          />
        ) : (
          <EmptyState
            icon="calendar-outline"
            title={empty.title}
            message={empty.body}
            actionLabel={s.newEvent}
            onAction={() => router.push('/events/new')}
          />
        )
      }
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <ActivityIndicator className="pt-4" color={colors.accent} />
        ) : null
      }
      renderItem={({ item }) => <EventCard event={item} isHost={item.host.id === myId} />}
    />
  );
}

function DiscoverList({
  filters,
  myId,
  header,
}: {
  filters: EventFilters;
  myId: string | undefined;
  header: ReactElement;
}) {
  const query = useDiscoverEvents(filters);
  return (
    <EventList
      query={query}
      myId={myId}
      header={header}
      empty={{ title: s.discoverEmptyTitle, body: s.discoverEmptyBody }}
    />
  );
}

function MyEvents({ myId }: { myId: string | undefined }) {
  const query = useMyEvents();
  return (
    <EventList
      query={query}
      myId={myId}
      empty={{ title: s.yoursEmptyTitle, body: s.yoursEmptyBody }}
    />
  );
}

function MapView({ filters, myId }: { filters: EventFilters; myId: string | undefined }) {
  const { colors } = useTheme();
  // The whole world until the map reports what's on screen.
  const [box, setBox] = useState<MapBox>(WORLD);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const query = useMapEvents({ ...filters, box });
  const events = useMemo(() => query.data ?? [], [query.data]);
  const selected = events.find((event) => event.id === selectedId) ?? null;

  return (
    <View className="flex-1">
      <Suspense
        fallback={
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color={colors.accent} accessibilityLabel={s.mapLoading} />
          </View>
        }
      >
        <EventsMap events={events} onSelect={setSelectedId} onBoxChange={setBox} />
      </Suspense>
      <View className="absolute left-4 right-4" style={{ bottom: 40 }} pointerEvents="box-none">
        {selected ? (
          <View className="gap-2">
            <View className="items-end">
              <IconButton
                icon="close"
                accessibilityLabel={s.closePreview}
                onPress={() => setSelectedId(null)}
              />
            </View>
            <EventCard event={selected} isHost={selected.host.id === myId} />
          </View>
        ) : query.isError ? (
          <Card>
            <Text tone="muted">{s.discoverLoadError}</Text>
          </Card>
        ) : events.length >= MAP_LIMIT ? (
          <Card>
            <Text tone="muted">{s.mapTooMany}</Text>
          </Card>
        ) : null}
      </View>
    </View>
  );
}
