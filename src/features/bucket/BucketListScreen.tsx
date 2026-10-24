import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { lazy, Suspense, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Card,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Sheet,
  Skeleton,
  Text,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { isMapSupported } from '../map/support';
import { usePerson } from '../social/api';
import { personName } from '../social/people';
import { useTrips } from '../trips/api';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { formatDate, toISODate } from '../trips/dates';
import { useBucketList, useBucketMap, useSetBucketItemDone } from './api';
import { bucketCounts } from './logic';
import type { BucketItem, BucketVisibility } from './types';

// Loaded only when maps are supported, so Expo Go and web never evaluate the native module.
const BucketMap = lazy(() =>
  import('./BucketMap').then((module) => ({ default: module.BucketMap })),
);

const s = strings.bucket;

const visibilityIcons: Record<
  BucketVisibility,
  'lock-closed-outline' | 'people-outline' | 'globe-outline'
> = {
  private: 'lock-closed-outline',
  followers: 'people-outline',
  public: 'globe-outline',
};

/** Someone's bucket list (mine to edit), as a list or on its own map. */
export function BucketListScreen({ userId }: { userId: string }) {
  const myId = useAuth().session?.user.id;
  const isMine = userId === myId;
  const person = usePerson(userId);
  const [view, setView] = useState<'list' | 'map'>('list');

  const title = isMine ? s.title : person.data ? s.theirTitle(personName(person.data)) : s.title;

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top', 'bottom']}>
      <ScreenHeader
        leading="back"
        leadingLabel={s.back}
        title={title}
        trailing={
          isMine ? (
            <IconButton
              icon="add"
              variant="plain"
              accessibilityLabel={s.add}
              onPress={() => router.push('/bucket/item')}
            />
          ) : undefined
        }
      />
      {isMapSupported ? (
        <View className="flex-row gap-2 px-6 pb-3">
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
      {view === 'map' ? (
        <MapView userId={userId} isMine={isMine} />
      ) : (
        <ListView userId={userId} isMine={isMine} />
      )}
    </SafeAreaView>
  );
}

function ListView({ userId, isMine }: { userId: string; isMine: boolean }) {
  const { colors } = useTheme();
  const list = useBucketList(userId);
  const items = useMemo(() => list.data?.pages.flat() ?? [], [list.data]);
  const counts = bucketCounts(items);
  const [ticked, setTicked] = useState<BucketItem | null>(null);

  return (
    <>
      <FlashList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
        ListHeaderComponent={
          items.length ? (
            <Text variant="caption" tone="accent" className="pb-2">
              {`${s.toDo(counts.toDo)} · ${s.doneCount(counts.done)}`}
            </Text>
          ) : null
        }
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ListEmptyComponent={
          list.isPending ? (
            <View className="gap-3" accessible accessibilityLabel={strings.ui.loading}>
              <Skeleton height={56} />
              <Skeleton height={56} />
            </View>
          ) : list.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title={s.loadError}
              actionLabel={s.retry}
              onAction={() => void list.refetch()}
            />
          ) : (
            <EmptyState
              icon="star-outline"
              title={isMine ? s.emptyMineTitle : s.emptyTheirsTitle}
              message={isMine ? s.emptyMineBody : s.emptyTheirsBody}
              actionLabel={isMine ? s.add : undefined}
              onAction={isMine ? () => router.push('/bucket/item') : undefined}
            />
          )
        }
        ListFooterComponent={
          list.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null
        }
        renderItem={({ item }) => (
          <BucketRow item={item} isMine={isMine} onTicked={() => setTicked(item)} />
        )}
      />
      {ticked ? <TickedSheet item={ticked} onClose={() => setTicked(null)} /> : null}
    </>
  );
}

function BucketRow({
  item,
  isMine,
  onTicked,
}: {
  item: BucketItem;
  isMine: boolean;
  onTicked: () => void;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const setDone = useSetBucketItemDone();
  const done = !!item.doneAt;
  const details = [
    item.placeName,
    item.doneAt ? s.doneOn(formatDate(toISODate(new Date(item.doneAt)))) : null,
  ].filter(Boolean);

  const toggle = () =>
    setDone.mutate(
      { id: item.id, done: !done },
      {
        onSuccess: () => {
          if (!done) onTicked();
        },
        onError: () => toast.show({ message: s.failed, type: 'error' }),
      },
    );

  return (
    <View className="min-h-16 flex-row items-center gap-3 py-2">
      {isMine ? (
        <IconButton
          icon={done ? 'checkmark-circle' : 'ellipse-outline'}
          variant="plain"
          accessibilityLabel={done ? s.markNotDone(item.title) : s.markDone(item.title)}
          selected={done}
          onPress={toggle}
        />
      ) : (
        <Icon
          name={done ? 'checkmark-circle' : 'star-outline'}
          color={done ? colors.accent : colors.inkMuted}
        />
      )}
      <Pressable
        disabled={!isMine}
        accessibilityRole={isMine ? 'button' : undefined}
        accessibilityHint={isMine ? s.editItem : undefined}
        onPress={() => router.push({ pathname: '/bucket/item', params: { itemId: item.id } })}
        className="flex-1 gap-0.5"
      >
        <Text
          variant="bodyStrong"
          tone={done ? 'muted' : 'default'}
          className={done ? 'line-through' : ''}
        >
          {item.title}
        </Text>
        {details.length ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {details.join(' · ')}
          </Text>
        ) : null}
        {item.note ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {item.note}
          </Text>
        ) : null}
      </Pressable>
      {isMine ? (
        <View accessible accessibilityLabel={s.visibility[item.visibility]}>
          <Icon name={visibilityIcons[item.visibility]} size={16} color={colors.inkMuted} />
        </View>
      ) : null}
    </View>
  );
}

/** Right after ticking an item off: which trip did it (optional)? */
function TickedSheet({ item, onClose }: { item: BucketItem; onClose: () => void }) {
  const trips = useTrips();
  const setDone = useSetBucketItemDone();
  const recent = useMemo(() => trips.data?.pages.flat().slice(0, 6) ?? [], [trips.data]);

  return (
    <Sheet visible onClose={onClose} title={s.tickedTitle}>
      <View className="gap-4">
        <Text tone="muted">{s.tickedBody}</Text>
        <View className="flex-row flex-wrap gap-2">
          {recent.map((trip) => (
            <Chip
              key={trip.id}
              label={trip.title}
              icon="map-outline"
              onPress={() =>
                setDone.mutate({ id: item.id, done: true, tripId: trip.id }, { onSettled: onClose })
              }
            />
          ))}
          <Chip label={s.noTrip} onPress={onClose} />
        </View>
      </View>
    </Sheet>
  );
}

function MapView({ userId, isMine }: { userId: string; isMine: boolean }) {
  const { colors } = useTheme();
  const map = useBucketMap(userId);
  const items = useMemo(() => map.data ?? [], [map.data]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  if (map.isPending) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color={colors.accent} accessibilityLabel={strings.ui.loading} />
      </View>
    );
  }
  if (map.isError) {
    return (
      <EmptyState
        icon="cloud-offline-outline"
        title={s.loadError}
        actionLabel={s.retry}
        onAction={() => void map.refetch()}
      />
    );
  }

  return (
    <View className="flex-1">
      <Suspense
        fallback={
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color={colors.accent} />
          </View>
        }
      >
        <BucketMap items={items} onSelect={setSelectedId} />
      </Suspense>
      <View className="absolute left-4 right-4" style={{ bottom: 40 }} pointerEvents="box-none">
        {selected ? (
          <Card>
            <View className="flex-row items-start gap-2">
              <View className="flex-1 gap-1">
                <Text variant="heading">{selected.title}</Text>
                {selected.placeName ? (
                  <Text variant="caption" tone="muted">
                    {selected.placeName}
                  </Text>
                ) : null}
                {selected.doneAt ? (
                  <Text variant="caption" tone="accent">
                    {s.doneOn(formatDate(toISODate(new Date(selected.doneAt))))}
                  </Text>
                ) : null}
              </View>
              <IconButton
                icon="close"
                variant="plain"
                accessibilityLabel={s.closePreview}
                onPress={() => setSelectedId(null)}
              />
            </View>
            {isMine ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: '/bucket/item', params: { itemId: selected.id } })
                }
                className="pt-2"
              >
                <Text tone="accent">{s.editItem}</Text>
              </Pressable>
            ) : null}
          </Card>
        ) : items.length === 0 ? (
          <Card>
            <Text tone="muted">{s.mapEmpty}</Text>
          </Card>
        ) : null}
      </View>
    </View>
  );
}
