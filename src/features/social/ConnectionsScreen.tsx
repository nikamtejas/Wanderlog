import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Chip,
  EmptyState,
  IconButton,
  Input,
  Skeleton,
  Text,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import {
  useFollowCounts,
  useFollowers,
  useFollowing,
  usePeopleSearch,
  usePerson,
  useRemoveFollower,
} from './api';
import { FollowButton } from './components/FollowButton';
import { PersonRow } from './components/PersonRow';
import { personName, searchPattern } from './people';
import type { Person } from './types';

const s = strings.social;

export type ConnectionsTab = 'followers' | 'following';

/** Followers / Following of anyone, with "Find people" on my own Following tab. */
export function ConnectionsScreen({
  userId,
  initialTab,
}: {
  userId: string;
  initialTab: ConnectionsTab;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const myId = useAuth().session?.user.id;
  const isMe = userId === myId;
  const [tab, setTab] = useState<ConnectionsTab>(initialTab);
  const [query, setQuery] = useState('');

  const person = usePerson(userId);
  const counts = useFollowCounts(userId);
  const followers = useFollowers(userId);
  const following = useFollowing(userId);
  const list = tab === 'followers' ? followers : following;

  const canSearch = isMe && tab === 'following';
  const searching = canSearch && searchPattern(query) !== null;
  const search = usePeopleSearch(canSearch ? query : '');
  const removeFollower = useRemoveFollower();

  const active = searching ? search : list;
  const people = useMemo(
    (): Person[] =>
      searching
        ? (search.data?.pages.flat() ?? [])
        : (list.data?.pages.flat().map((connection) => connection.person) ?? []),
    [searching, search.data, list.data],
  );

  const total = tab === 'followers' ? counts.data?.followers : counts.data?.following;
  // RLS returns an empty list for a private account I don't follow; the counts stay public.
  const hiddenByPrivacy =
    !isMe && !!person.data?.isPrivate && people.length === 0 && (total ?? 0) > 0;

  const remove = (follower: Person) =>
    removeFollower.mutate(follower.id, {
      onError: () => toast.show({ message: s.actionFailed, type: 'error' }),
    });

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader
        leading="back"
        leadingLabel={s.back}
        title={person.data ? personName(person.data) : undefined}
      />
      <View className="gap-4 px-6 pb-2">
        <View className="flex-row gap-2">
          <Chip
            label={`${s.followers}${counts.data ? ` · ${counts.data.followers}` : ''}`}
            selected={tab === 'followers'}
            onPress={() => setTab('followers')}
          />
          <Chip
            label={`${s.following}${counts.data ? ` · ${counts.data.following}` : ''}`}
            selected={tab === 'following'}
            onPress={() => setTab('following')}
          />
        </View>
        {canSearch ? (
          <Input
            label={s.findPeople}
            placeholder={s.searchPlaceholder}
            icon="search"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            hint={query.trim().length === 1 ? s.searchHint : undefined}
          />
        ) : null}
      </View>

      <FlashList
        data={people}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
        renderItem={({ item }) => (
          <PersonRow
            person={item}
            trailing={
              <>
                <FollowButton person={item} />
                {isMe && tab === 'followers' && !searching ? (
                  <IconButton
                    icon="close"
                    variant="plain"
                    accessibilityLabel={s.removeHint(personName(item))}
                    onPress={() => remove(item)}
                  />
                ) : null}
              </>
            }
          />
        )}
        onEndReached={() => {
          if (active.hasNextPage && !active.isFetchingNextPage) void active.fetchNextPage();
        }}
        ListEmptyComponent={
          active.isPending ? (
            <View className="gap-3 pt-2" accessible accessibilityLabel={strings.ui.loading}>
              <Skeleton height={56} radius={16} />
              <Skeleton height={56} radius={16} />
            </View>
          ) : active.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title={s.loadError}
              actionLabel={s.retry}
              onAction={() => void active.refetch()}
            />
          ) : hiddenByPrivacy ? (
            <EmptyState
              icon="lock-closed-outline"
              title={s.privateListTitle}
              message={s.privateListBody}
            />
          ) : (
            <View className="pt-6">
              <Text tone="muted" className="text-center">
                {searching
                  ? s.noResults
                  : tab === 'followers'
                    ? s.emptyFollowers
                    : s.emptyFollowing}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          active.isFetchingNextPage ? (
            <ActivityIndicator className="py-6" color={colors.accent} />
          ) : null
        }
      />
    </SafeAreaView>
  );
}
