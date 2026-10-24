import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  EmptyState,
  Icon,
  PressableScale,
  Skeleton,
  Text,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { ExploreList } from '../explore/ExploreList';
import { useMediaUrls } from '../media/api';
import { personName } from '../social/people';
import { useFeed, useNewStepSignal, useToggleBookmark, useToggleLike } from './api';
import { CommentsSheet } from './components/CommentsSheet';
import { FeedCard } from './components/FeedCard';
import { ReportSheet } from './components/ReportSheet';
import type { FeedItem, FeedScope } from './types';

const f = strings.feed;
const GUTTER = 24;

/** Following and Saved are feed lists; Explore ranks everyone's public trips. */
type FeedTab = FeedScope | 'explore';

/**
 * The Feed tab: new steps from the people and trips I follow, public trips on Explore, or the
 * steps I saved.
 */
export function FeedScreen() {
  const { colors } = useTheme();
  const { show: showToast } = useToast();
  const myId = useAuth().session?.user.id;
  const [tab, setTab] = useState<FeedTab>('following');
  // Explore has its own list; the feed query stays on Following meanwhile.
  const scope: FeedScope = tab === 'saved' ? 'saved' : 'following';
  const [hasNew, setHasNew] = useState(false);
  const [commentsFor, setCommentsFor] = useState<FeedItem | null>(null);
  const [moreFor, setMoreFor] = useState<FeedItem | null>(null);
  const listRef = useRef<FlashListRef<FeedItem>>(null);

  const feed = useFeed(scope);
  const items = useMemo(() => feed.data?.pages.flat() ?? [], [feed.data]);
  const photos = useMemo(
    () => items.flatMap((item) => (item.photos[0] ? [item.photos[0]] : [])),
    [items],
  );
  const photoUrls = useMediaUrls(photos);

  useNewStepSignal(() => setHasNew(true));

  const { mutate: likeStep } = useToggleLike();
  const { mutate: bookmarkStep } = useToggleBookmark();
  const onToggleLike = useCallback(
    (item: FeedItem) =>
      likeStep(
        { stepId: item.id, like: !item.liked },
        { onError: () => showToast({ message: f.actionFailed, type: 'error' }) },
      ),
    [likeStep, showToast],
  );
  const onToggleBookmark = useCallback(
    (item: FeedItem) =>
      bookmarkStep(
        { stepId: item.id, save: !item.bookmarked },
        { onError: () => showToast({ message: f.actionFailed, type: 'error' }) },
      ),
    [bookmarkStep, showToast],
  );

  const showNewest = () => {
    setHasNew(false);
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    if (tab !== 'following') setTab('following');
    else void feed.refetch();
  };

  const header = (
    <View className="gap-4 pb-6 pt-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="display">{f.title}</Text>
        <Button
          label={strings.events.openEvents}
          icon="calendar-outline"
          variant="secondary"
          accessibilityHint={strings.events.openEventsHint}
          onPress={() => router.push('/events')}
        />
      </View>
      <View className="flex-row gap-2">
        <Chip
          label={f.following}
          selected={tab === 'following'}
          onPress={() => setTab('following')}
        />
        <Chip
          label={f.explore}
          icon="compass-outline"
          selected={tab === 'explore'}
          onPress={() => setTab('explore')}
        />
        <Chip
          label={f.saved}
          icon="bookmark-outline"
          selected={tab === 'saved'}
          onPress={() => setTab('saved')}
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {tab === 'explore' ? (
        <ExploreList header={header} />
      ) : (
        <FlashList
          ref={listRef}
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <FeedCard
              item={item}
              photoUri={photoUrls.data?.[item.photos[0]?.id ?? '']?.['md.jpg']}
              onToggleLike={onToggleLike}
              onComments={setCommentsFor}
              onToggleBookmark={onToggleBookmark}
              onMore={item.author.id === myId ? undefined : setMoreFor}
            />
          )}
          contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={feed.isRefetching && !feed.isFetchingNextPage}
              onRefresh={() => {
                setHasNew(false);
                void feed.refetch();
              }}
              tintColor={colors.accent}
            />
          }
          onEndReached={() => {
            if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
          }}
          ListHeaderComponent={header}
          ListEmptyComponent={
            feed.isPending ? (
              <View className="gap-4" accessible accessibilityLabel={strings.ui.loading}>
                <View className="flex-row items-center gap-3">
                  <Skeleton height={32} width={32} radius={16} />
                  <Skeleton height={18} width="50%" />
                </View>
                <Skeleton height={280} radius={24} />
                <Skeleton height={22} width="70%" />
              </View>
            ) : feed.isError ? (
              <EmptyState
                icon="cloud-offline-outline"
                title={f.loadError}
                actionLabel={f.retry}
                onAction={() => void feed.refetch()}
              />
            ) : scope === 'saved' ? (
              <EmptyState
                icon="bookmark-outline"
                title={f.savedEmptyTitle}
                message={f.savedEmptyBody}
              />
            ) : (
              <EmptyState
                icon="newspaper-outline"
                title={f.emptyTitle}
                message={f.emptyBody}
                actionLabel={myId ? f.findPeople : undefined}
                onAction={() =>
                  router.push({
                    pathname: '/connections/[userId]',
                    params: { userId: myId!, tab: 'following' },
                  })
                }
              />
            )
          }
          ListFooterComponent={
            feed.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null
          }
        />
      )}

      {hasNew ? (
        <Animated.View
          entering={FadeInUp}
          exiting={FadeOutUp}
          style={styles.pill}
          pointerEvents="box-none"
        >
          <PressableScale
            onPress={showNewest}
            accessibilityLabel={f.newSteps}
            accessibilityHint={f.newStepsHint}
            className="flex-row items-center gap-1.5 rounded-full bg-accent px-4 py-2.5"
          >
            <Icon name="arrow-up" size={16} color={colors.onAccent} />
            <Text variant="label" tone="onAccent">
              {f.newSteps}
            </Text>
          </PressableScale>
        </Animated.View>
      ) : null}

      <CommentsSheet step={commentsFor} onClose={() => setCommentsFor(null)} />
      <ReportSheet
        target={moreFor ? { kind: 'step', stepId: moreFor.id, userId: moreFor.author.id } : null}
        name={moreFor ? personName(moreFor.author) : ''}
        onClose={() => setMoreFor(null)}
      />
    </SafeAreaView>
  );
}

// Plain styles: className isn't applied to Reanimated views on native.
const styles = StyleSheet.create({
  pill: { position: 'absolute', left: 0, right: 0, top: 64, alignItems: 'center' },
});
