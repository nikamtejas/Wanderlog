import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Avatar, Icon, IconButton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { personName } from '../../social/people';
import { timeAgo } from '../logic';
import type { FeedItem } from '../types';
import { LikeButton, useHeartBurst } from './LikeButton';

const f = strings.feed;
/** Keep tall portraits and wide panoramas from taking over the screen. */
const MIN_ASPECT = 4 / 5;
const MAX_ASPECT = 1.91;

type FeedCardProps = {
  item: FeedItem;
  /** Resized photo (md.jpg), never the original. */
  photoUri: string | undefined;
  onToggleLike: (item: FeedItem) => void;
  onComments: (item: FeedItem) => void;
  onToggleBookmark: (item: FeedItem) => void;
  /** Report and block; left out on my own steps. */
  onMore?: (item: FeedItem) => void;
};

function photoAspect(item: FeedItem): number {
  const photo = item.photos[0];
  if (!photo?.width || !photo.height) return 4 / 3;
  return Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, photo.width / photo.height));
}

/** One step in the feed: who, where, the photo as the hero, a few lines of story, actions. */
export const FeedCard = memo(function FeedCard({
  item,
  photoUri,
  onToggleLike,
  onComments,
  onToggleBookmark,
  onMore,
}: FeedCardProps) {
  const { colors } = useTheme();
  const name = personName(item.author);
  const heading = item.title?.trim() || item.placeName || item.tripTitle;
  const burst = useHeartBurst();

  const openTrip = useCallback(
    () => router.push({ pathname: '/trips/[tripId]', params: { tripId: item.tripId } }),
    [item.tripId],
  );
  const openProfile = () =>
    router.push({ pathname: '/people/[userId]', params: { userId: item.author.id } });

  // Double tap the photo to like (never unlikes); a single tap opens the trip.
  const photoGesture = useMemo(() => {
    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .onEnd((_event, success) => {
        if (!success) return;
        scheduleOnRN(burst.play);
        if (!item.liked) scheduleOnRN(onToggleLike, item);
      });
    const singleTap = Gesture.Tap().onEnd((_event, success) => {
      if (success) scheduleOnRN(openTrip);
    });
    return Gesture.Exclusive(doubleTap, singleTap);
  }, [item, onToggleLike, openTrip, burst.play]);

  return (
    <View className="gap-3 pb-8">
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={name}
          accessibilityHint={f.openProfileHint}
          onPress={openProfile}
          className="flex-1 flex-row items-center gap-3"
        >
          <Avatar name={name} uri={item.author.avatarUrl} size="sm" />
          <View className="flex-1">
            <Text variant="bodyStrong" numberOfLines={1}>
              {name}
            </Text>
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {f.onTrip(item.tripTitle)} · {timeAgo(item.createdAt)}
            </Text>
          </View>
        </Pressable>
        {onMore ? (
          <IconButton
            icon="ellipsis-horizontal"
            variant="plain"
            accessibilityLabel={f.more}
            onPress={() => onMore(item)}
          />
        ) : null}
      </View>

      {photoUri ? (
        <GestureDetector gesture={photoGesture}>
          <View
            accessible
            accessibilityRole="imagebutton"
            accessibilityLabel={f.photoLabel(item.placeName ?? item.tripTitle)}
            accessibilityHint={f.openTripHint}
            accessibilityActions={[{ name: 'activate' }, { name: 'longpress', label: f.like }]}
            onAccessibilityAction={(event) =>
              event.nativeEvent.actionName === 'longpress' ? onToggleLike(item) : openTrip()
            }
            className="overflow-hidden rounded-xl bg-surface-muted"
            style={{ aspectRatio: photoAspect(item) }}
          >
            <Image
              source={photoUri}
              contentFit="cover"
              transition={200}
              style={StyleSheet.absoluteFill}
              accessibilityIgnoresInvertColors
            />
            {item.photos.length > 1 ? (
              <View className="absolute right-3 top-3 flex-row items-center gap-1 rounded-full bg-surface px-2.5 py-1">
                <Icon name="images-outline" size={14} color={colors.ink} />
                <Text variant="caption">{f.morePhotos(item.photos.length - 1)}</Text>
              </View>
            ) : null}
            <View pointerEvents="none" style={styles.center}>
              <Animated.View style={burst.style}>
                <Icon name="heart" size={88} color="#FFFFFF" />
              </Animated.View>
            </View>
          </View>
        </GestureDetector>
      ) : null}

      <Pressable
        accessibilityRole="link"
        accessibilityHint={f.openTripHint}
        onPress={openTrip}
        className="gap-1"
      >
        <Text variant="heading" numberOfLines={2}>
          {heading}
        </Text>
        {item.placeName && item.placeName !== heading ? (
          <View className="flex-row items-center gap-1">
            <Icon name="location-outline" size={14} color={colors.inkMuted} />
            <Text variant="caption" tone="muted" numberOfLines={1} className="shrink">
              {item.placeName}
            </Text>
          </View>
        ) : null}
        {item.story ? (
          <Text numberOfLines={3} className="pt-1">
            {item.story}
          </Text>
        ) : null}
      </Pressable>

      <View className="flex-row items-center gap-3">
        <LikeButton liked={item.liked} count={item.likeCount} onToggle={() => onToggleLike(item)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={f.comment}
          accessibilityValue={{ text: f.comments(item.commentCount) }}
          hitSlop={8}
          onPress={() => onComments(item)}
          className="min-h-11 flex-row items-center gap-1.5 pr-2"
        >
          <Icon name="chatbubble-outline" size={22} color={colors.ink} />
          {item.commentCount > 0 ? (
            <Text variant="label" tone="muted">
              {item.commentCount}
            </Text>
          ) : null}
        </Pressable>
        <View className="flex-1" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.bookmarked ? f.unsave : f.save}
          accessibilityState={{ selected: item.bookmarked }}
          hitSlop={8}
          onPress={() => onToggleBookmark(item)}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Icon
            name={item.bookmarked ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={item.bookmarked ? colors.accent : colors.ink}
          />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
