import { FlashList } from '@shopify/flash-list';
import { useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';

import { Chip, EmptyState, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useMediaUrls } from '../media/api';
import { useExploreTrips } from './api';
import { ExploreTripCard } from './components/ExploreTripCard';
import type { ExploreSort } from './types';

const x = strings.explore;
const GUTTER = 24;

/** Explore inside the Feed tab: public trips, Trending or All-time, most loved first. */
export function ExploreList({ header }: { header: ReactElement }) {
  const { colors } = useTheme();
  const [sort, setSort] = useState<ExploreSort>('trending');
  const explore = useExploreTrips(sort);
  const trips = useMemo(() => explore.data?.pages.flat() ?? [], [explore.data]);
  const covers = useMemo(() => trips.flatMap((trip) => (trip.cover ? [trip.cover] : [])), [trips]);
  const coverUrls = useMediaUrls(covers);

  return (
    <FlashList
      data={trips}
      keyExtractor={(trip) => trip.id}
      renderItem={({ item }) => (
        <ExploreTripCard
          trip={item}
          sort={sort}
          coverUri={item.cover ? coverUrls.data?.[item.cover.id]?.['md.jpg'] : undefined}
        />
      )}
      contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={explore.isRefetching && !explore.isFetchingNextPage}
          onRefresh={() => void explore.refetch()}
          tintColor={colors.accent}
        />
      }
      onEndReached={() => {
        if (explore.hasNextPage && !explore.isFetchingNextPage) void explore.fetchNextPage();
      }}
      ListHeaderComponent={
        <View>
          {header}
          <View className="gap-3 pb-6">
            <View
              className="flex-row gap-2"
              accessibilityRole="tablist"
              accessibilityLabel={x.sortLabel}
            >
              <Chip
                label={x.trending}
                icon="flame-outline"
                selected={sort === 'trending'}
                onPress={() => setSort('trending')}
              />
              <Chip
                label={x.top}
                icon="trophy-outline"
                selected={sort === 'top'}
                onPress={() => setSort('top')}
              />
            </View>
            <Text tone="muted">{x.intro[sort]}</Text>
          </View>
        </View>
      }
      ListEmptyComponent={
        explore.isPending ? (
          <View className="gap-3" accessible accessibilityLabel={strings.ui.loading}>
            <Skeleton height={260} radius={24} />
            <Skeleton height={28} width="70%" />
            <Skeleton height={18} width="40%" />
          </View>
        ) : explore.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={x.loadError}
            actionLabel={x.retry}
            onAction={() => void explore.refetch()}
          />
        ) : (
          <EmptyState icon="compass-outline" title={x.emptyTitle} message={x.emptyBody} />
        )
      }
      ListFooterComponent={
        explore.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null
      }
    />
  );
}
