import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Skeleton, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { newId, nowISO } from '../offline/sync';
import { storeStepInput, useCreateStep } from '../steps/api';
import { useTrip } from '../trips/api';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { formatDay } from '../trips/dates';
import { useTripAccess } from '../trips/TripDetailScreen';
import { useLinkStopToStep, useMovePlannedStops, usePlannedStops } from './api';
import { BudgetCard } from './components/BudgetCard';
import { StopRow } from './components/StopRow';
import { moveStop, planRows, totalNights } from './plan';
import type { PlannedStop } from './types';

const s = strings.planner;

export function PlanScreen({ tripId }: { tripId: string }) {
  const toast = useToast();
  const trip = useTrip(tripId);
  const access = useTripAccess(trip.data);
  const stops = usePlannedStops(tripId);
  const move = useMovePlannedStops(tripId);
  const createStep = useCreateStep();
  const link = useLinkStopToStep(tripId);
  const list = useMemo(() => stops.data ?? [], [stops.data]);
  const rows = useMemo(() => planRows(list), [list]);

  const addStop = () => router.push({ pathname: '/trips/[tripId]/plan/stop', params: { tripId } });

  /** Turns the stop into a real step now (like "Add a step" with the place filled in). */
  const markVisited = (stop: PlannedStop) => {
    if (!stop.location) return;
    const id = newId();
    createStep.mutate(
      {
        id,
        input: storeStepInput({
          tripId,
          place: {
            name: stop.placeName ?? stop.title ?? '',
            lat: stop.location.lat,
            lng: stop.location.lng,
            countryCode: stop.countryCode,
          },
          arrivedAt: new Date(),
          title: stop.title ?? '',
          story: '',
          visibility: null,
        }),
        editedAt: nowISO(),
      },
      // The link needs the step on the server, so it waits until the step is saved.
      { onSuccess: () => link.mutate({ id: stop.id, stepId: id }) },
    );
    toast.show({ message: s.markedVisited, type: 'success' });
  };

  const header = (
    <View className="gap-4 pb-4">
      {trip.data ? <Text variant="display">{trip.data.title}</Text> : null}
      {list.length ? (
        <Text variant="caption" tone="accent">
          {s.summary(list.length, totalNights(list))}
        </Text>
      ) : null}
      <BudgetCard tripId={tripId} stops={list} canManage={access.manage} />
      {access.contribute ? <Button label={s.addStop} icon="add" onPress={addStop} /> : null}
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader leading="back" leadingLabel={s.back} title={s.title} />
      {stops.isPending ? (
        <View className="gap-3 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={120} />
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      ) : stops.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={s.loadError}
          actionLabel={s.retry}
          onAction={() => void stops.refetch()}
        />
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(row) => row.key}
          getItemType={(row) => row.type}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40, paddingTop: 8 }}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <EmptyState icon="map-outline" title={s.emptyTitle} message={s.emptyBody} />
          }
          renderItem={({ item }) =>
            item.type === 'date' ? (
              <Text variant="label" tone="muted" className="pb-1 pt-4">
                {item.date ? formatDay(item.date) : s.noDate}
              </Text>
            ) : (
              <StopRow
                stop={item.stop}
                canEdit={access.contribute}
                canMoveUp={list[item.index - 1]?.plannedDate === item.stop.plannedDate}
                canMoveDown={list[item.index + 1]?.plannedDate === item.stop.plannedDate}
                onMove={(direction) => {
                  const changes = moveStop(list, item.index, direction);
                  if (changes.length) move.mutate(changes);
                }}
                onMarkVisited={() => markVisited(item.stop)}
              />
            )
          }
        />
      )}
    </SafeAreaView>
  );
}
