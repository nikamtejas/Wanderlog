import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, IconButton, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { InvitationsCard } from '../groups/components/InvitationsCard';
import { OnThisDayCard } from '../memories/components/OnThisDayCard';
import { useTrips } from './api';
import { TripCard } from './components/TripCard';

const t = strings.trips;

export function TripsScreen() {
  const { colors } = useTheme();
  const query = useTrips();
  const trips = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);
  // Only the pull gesture shows the spinner, not background refetches.
  const [pulling, setPulling] = useState(false);

  const refresh = async () => {
    setPulling(true);
    await query.refetch();
    setPulling(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <View className="flex-row items-center justify-between px-6 pb-2 pt-4">
        <Text variant="display">{strings.tabs.trips}</Text>
        <IconButton
          icon="add"
          accessibilityLabel={t.newTrip}
          onPress={() => router.push('/trips/new')}
        />
      </View>

      {query.isPending ? (
        <View className="gap-3 px-6 pt-2" accessible accessibilityLabel={t.loadingTrips}>
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} height={96} radius={16} />
          ))}
        </View>
      ) : query.isError && trips.length === 0 ? (
        <View className="flex-1 justify-center">
          <EmptyState
            icon="cloud-offline-outline"
            title={t.loadError}
            actionLabel={t.retry}
            onAction={() => void query.refetch()}
          />
        </View>
      ) : (
        <FlashList
          data={trips}
          ListHeaderComponent={
            <>
              <InvitationsCard />
              <OnThisDayCard />
            </>
          }
          keyExtractor={(trip) => trip.id}
          renderItem={({ item }) => (
            <TripCard
              trip={item}
              onPress={() =>
                router.push({ pathname: '/trips/[tripId]', params: { tripId: item.id } })
              }
            />
          )}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 }}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          refreshControl={
            <RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.accent} />
          }
          ListEmptyComponent={
            <EmptyState
              icon="albums-outline"
              title={t.emptyTitle}
              message={t.emptyBody}
              actionLabel={t.startTrip}
              onAction={() => router.push('/trips/new')}
            />
          }
          ListFooterComponent={
            query.isFetchingNextPage ? (
              <ActivityIndicator className="py-6" color={colors.accent} />
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

function Separator() {
  return <View className="h-3" />;
}
