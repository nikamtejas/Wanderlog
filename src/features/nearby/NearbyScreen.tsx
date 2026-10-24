import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Chip, EmptyState, Icon, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { ScreenHeader } from '../trips/components/ScreenHeader';
import { CATEGORY_ORDER, NEARBY_CATEGORIES, type NearbyCategory } from './categories';
import { formatDistance, overpass, OverpassError, roundPoint, type NearbyPlace } from './overpass';

const s = strings.nearby;

type NearbyScreenProps = { lat: number; lng: number; placeName?: string };

/** Useful places around a point (a step, a planned stop), from OpenStreetMap. */
export function NearbyScreen({ lat, lng, placeName }: NearbyScreenProps) {
  const { colors } = useTheme();
  const [category, setCategory] = useState<NearbyCategory>('food');
  const point = roundPoint(lat, lng);
  const results = useQuery({
    queryKey: ['nearby', category, point.lat, point.lng],
    queryFn: () => overpass.nearby(category, lat, lng),
    // The client caches for a week and rate-limits; React Query shouldn't hammer it on retry.
    staleTime: Infinity,
    retry: false,
  });
  const busy = results.error instanceof OverpassError && [429, 504].includes(results.error.status);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="back" leadingLabel={s.back} title={s.title} />
      {placeName ? (
        <Text tone="muted" className="px-6 pb-2">
          {s.around(placeName)}
        </Text>
      ) : null}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2 px-6 pb-3"
        >
          {CATEGORY_ORDER.map((key) => (
            <Chip
              key={key}
              label={s.categories[key]}
              icon={NEARBY_CATEGORIES[key].icon}
              selected={category === key}
              onPress={() => setCategory(key)}
            />
          ))}
        </ScrollView>
      </View>

      {category === 'hospital' ? (
        <View className="px-6 pb-3">
          <Card>
            <View className="flex-row gap-3">
              <Icon name="call-outline" color={colors.danger} />
              <Text variant="caption" className="flex-1">
                {s.emergencyTip}
              </Text>
            </View>
          </Card>
        </View>
      ) : null}

      {results.isPending ? (
        <View className="gap-3 px-6" accessible accessibilityLabel={s.loading}>
          <Skeleton height={64} />
          <Skeleton height={64} />
          <Skeleton height={64} />
        </View>
      ) : results.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={busy ? s.busy : s.loadError}
          actionLabel={s.retry}
          onAction={() => void results.refetch()}
        />
      ) : (
        <FlashList
          data={results.data}
          keyExtractor={(place) => place.id}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
          ItemSeparatorComponent={() => <View className="h-px bg-line" />}
          ListEmptyComponent={
            <Text tone="muted" className="pt-6 text-center">
              {s.empty}
            </Text>
          }
          ListFooterComponent={
            <Text variant="caption" tone="muted" className="pt-6 text-center">
              {s.attribution}
            </Text>
          }
          renderItem={({ item }) => <PlaceRow place={item} />}
        />
      )}
    </SafeAreaView>
  );
}

function PlaceRow({ place }: { place: NearbyPlace }) {
  const openMap = () =>
    void Linking.openURL(
      `https://www.openstreetmap.org/${place.id}#map=18/${place.lat}/${place.lng}`,
    );
  return (
    <View className="gap-1 py-3">
      <Text variant="bodyStrong">{place.name}</Text>
      <Text variant="caption" tone="muted">
        {[s.distance(formatDistance(place.distanceM)), place.openingHours]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View className="flex-row flex-wrap gap-1 pt-1">
        <Button
          label={s.openMap}
          icon="map-outline"
          variant="ghost"
          accessibilityHint={s.openMapHint}
          onPress={openMap}
        />
        {place.phone ? (
          <Button
            label={s.call}
            icon="call-outline"
            variant="ghost"
            onPress={() => void Linking.openURL(`tel:${place.phone!.replace(/[^\d+]/g, '')}`)}
          />
        ) : null}
        {place.website?.startsWith('http') ? (
          <Button
            label={s.website}
            icon="globe-outline"
            variant="ghost"
            onPress={() => void Linking.openURL(place.website!)}
          />
        ) : null}
      </View>
    </View>
  );
}
