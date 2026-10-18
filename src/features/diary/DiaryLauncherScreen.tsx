import { Redirect, router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Skeleton } from '@/components/ui';
import { strings } from '@/lib/strings';

import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useTrips } from '../trips/api';

const t = strings.diary;

/** "Diary entry" in the + menu: opens the most recent trip's diary on today's page. */
export function DiaryLauncherScreen() {
  const trips = useTrips();
  const latest = trips.data?.pages[0]?.[0];

  if (latest) {
    return <Redirect href={{ pathname: '/trips/[tripId]/diary', params: { tripId: latest.id } }} />;
  }

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="close" leadingLabel={t.back} title={t.title} />
      {trips.isLoading ? (
        <View className="gap-4 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={72} radius={16} />
        </View>
      ) : trips.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={t.loadError}
          actionLabel={t.retry}
          onAction={() => trips.refetch()}
        />
      ) : (
        <EmptyState
          icon="book-outline"
          title={t.noTripTitle}
          message={t.noTripBody}
          actionLabel={t.startTrip}
          onAction={() => router.replace('/trips/new')}
        />
      )}
    </SafeAreaView>
  );
}
