import { router } from 'expo-router';
import { lazy, Suspense, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, IconButton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useWorldMapSteps, type WorldStep } from './api';
import { MapUnavailable } from './MapUnavailable';
import { isMapSupported } from './support';

// Loaded only when maps are supported, so Expo Go never evaluates the native module.
const WorldMap = lazy(() => import('./WorldMap').then((module) => ({ default: module.WorldMap })));

const m = strings.map;

export function WorldMapScreen() {
  const insets = useSafeAreaInsets();
  const query = useWorldMapSteps();
  const steps = useMemo(() => query.data ?? [], [query.data]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = steps.find((step) => step.id === selectedId) ?? null;
  const countryCount = useMemo(
    () => new Set(steps.map((step) => step.countryCode).filter(Boolean)).size,
    [steps],
  );

  if (!isMapSupported) {
    return (
      <View className="flex-1 bg-canvas" style={{ paddingTop: insets.top }}>
        <Header countries={countryCount} places={steps.length} />
        <MapUnavailable />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-canvas">
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <View className="flex-1 justify-center">
          <EmptyState
            icon="cloud-offline-outline"
            title={m.loadError}
            actionLabel={strings.trips.retry}
            onAction={() => void query.refetch()}
          />
        </View>
      ) : (
        <Suspense fallback={<Loading />}>
          <WorldMap steps={steps} onSelect={setSelectedId} />
        </Suspense>
      )}

      <View
        className="absolute left-4 right-4"
        style={{ top: insets.top + 8 }}
        pointerEvents="none"
      >
        <Header countries={countryCount} places={steps.length} floating />
      </View>

      <View className="absolute left-4 right-4" style={{ bottom: 40 }} pointerEvents="box-none">
        {selected ? (
          <PlacePreview step={selected} onClose={() => setSelectedId(null)} />
        ) : query.isSuccess && steps.length === 0 ? (
          <Card>
            <View className="gap-2">
              <Text variant="heading">{m.emptyTitle}</Text>
              <Text tone="muted">{m.emptyBody}</Text>
              <View className="pt-1">
                <Button
                  label={strings.trips.startTrip}
                  icon="add"
                  onPress={() => router.push('/trips/new')}
                />
              </View>
            </View>
          </Card>
        ) : null}
      </View>
    </View>
  );
}

function Header({
  countries,
  places,
  floating = false,
}: {
  countries: number;
  places: number;
  floating?: boolean;
}) {
  return (
    <View className={floating ? 'self-start rounded-lg bg-surface px-4 py-2' : 'px-6 pb-2 pt-4'}>
      <Text variant={floating ? 'heading' : 'display'}>{strings.tabs.map}</Text>
      {places > 0 ? (
        <Text variant="caption" tone="muted">
          {m.stats(countries, places)}
        </Text>
      ) : null}
    </View>
  );
}

function Loading() {
  const { colors } = useTheme();
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator color={colors.accent} accessibilityLabel={m.loading} />
    </View>
  );
}

function PlacePreview({ step, onClose }: { step: WorldStep; onClose: () => void }) {
  return (
    <Card>
      <View className="gap-1">
        <View className="flex-row items-center gap-2">
          <Text variant="caption" tone="muted" numberOfLines={1} className="flex-1">
            {step.tripTitle}
          </Text>
          <IconButton
            icon="close"
            variant="plain"
            accessibilityLabel={m.closePreview}
            onPress={onClose}
          />
        </View>
        <Text variant="heading" numberOfLines={1}>
          {step.placeName ?? step.tripTitle}
        </Text>
        <View className="pt-2">
          <Button
            label={m.openTrip}
            variant="secondary"
            icon="albums-outline"
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]', params: { tripId: step.tripId } })
            }
          />
        </View>
      </View>
    </Card>
  );
}
