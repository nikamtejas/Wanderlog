import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { Skeleton, Text } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useMediaUrls, useStepMedia, useTripMedia } from '../api';
import { MediaThumb } from './MediaThumb';

const THUMB = 88;
const m = strings.media;

/** Horizontal, paginated row of a trip's (or one step's) photos and videos. */
export function MediaStrip({ tripId, stepId }: { tripId: string; stepId?: string }) {
  // Both hooks always run (rules of hooks); an empty id disables the unused one.
  const tripMedia = useTripMedia(stepId ? '' : tripId);
  const stepMedia = useStepMedia(stepId ?? '');
  const query = stepId ? stepMedia : tripMedia;
  const items = useMemo(() => query.data?.pages.flat() ?? [], [query.data]);
  const urls = useMediaUrls(items);

  if (query.isPending) {
    return (
      <View className="flex-row gap-2" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={THUMB} width={THUMB} radius={12} />
        <Skeleton height={THUMB} width={THUMB} radius={12} />
        <Skeleton height={THUMB} width={THUMB} radius={12} />
      </View>
    );
  }
  if (query.isError || urls.isError) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => void (query.isError ? query.refetch() : urls.refetch())}
      >
        <Text tone="muted">
          {m.loadError} {m.retry}
        </Text>
      </Pressable>
    );
  }
  if (items.length === 0) return null;

  return (
    <View style={{ height: THUMB }}>
      <FlashList
        horizontal
        data={items}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        ItemSeparatorComponent={() => <View className="w-2" />}
        renderItem={({ item }) => (
          <MediaThumb
            item={item}
            urls={urls.data?.[item.id]}
            size={THUMB}
            onPress={() =>
              router.push({ pathname: '/media/[mediaId]', params: { mediaId: item.id } })
            }
          />
        )}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
      />
    </View>
  );
}
