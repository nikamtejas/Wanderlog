import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, Skeleton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { useMediaUrls } from '../media/api';
import { wrappedYears } from '../memories/wrapped';
import { useFollowStatus } from '../social/api';
import { personName } from '../social/people';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { toISODate } from '../trips/dates';
import { useFootprint, useProfile, useProfileTrips } from './api';
import { ProfileHeader } from './components/ProfileHeader';
import { StatsRow } from './components/StatsRow';
import { TripTile } from './components/TripTile';
import { WorldCard } from './components/WorldCard';
import { profileStats, visitedCountries } from './stats';
import type { Profile, ProfileTrip } from './types';

const p = strings.profile;
const GUTTER = 24;
const GAP = 12;

type ProfileScreenProps = {
  userId: string;
  /** Pushed screens get a back button; the Profile tab doesn't. */
  showBack?: boolean;
  /** Extra content under the trips on my own profile (account settings, sign out). */
  footer?: ReactElement;
};

/** Anyone's profile: who they are, where they've been and their trips, as I may see them. */
export function ProfileScreen({ userId, showBack = false, footer }: ProfileScreenProps) {
  const profile = useProfile(userId);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      {showBack ? <ScreenHeader leading="back" leadingLabel={p.back} /> : null}
      {profile.isPending ? (
        <View
          className="items-center gap-4 px-6 pt-6"
          accessible
          accessibilityLabel={strings.ui.loading}
        >
          <Skeleton height={80} width={80} radius={40} />
          <Skeleton height={36} width="60%" />
          <Skeleton height={18} width="40%" />
          <Skeleton height={84} radius={16} />
        </View>
      ) : profile.data ? (
        <ProfileBody profile={profile.data} footer={footer} />
      ) : profile.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={p.loadError}
          actionLabel={p.retry}
          onAction={() => void profile.refetch()}
        />
      ) : (
        <EmptyState icon="person-outline" title={p.notFoundTitle} message={p.notFoundBody} />
      )}
    </SafeAreaView>
  );
}

function ProfileBody({ profile, footer }: { profile: Profile; footer?: ReactElement }) {
  const { colors } = useTheme();
  const myId = useAuth().session?.user.id;
  const isMine = profile.id === myId;
  const followStatus = useFollowStatus(profile.id);
  // RLS already hides their trips and steps; this only picks the friendlier empty state.
  const locked = !isMine && profile.isPrivate && followStatus.data !== 'accepted';

  const footprint = useFootprint(profile.id);
  const trips = useProfileTrips(profile.id);
  const tripList = useMemo(() => trips.data?.pages.flat() ?? [], [trips.data]);
  const covers = useMemo(
    () => tripList.flatMap((trip) => (trip.cover ? [trip.cover] : [])),
    [tripList],
  );
  const coverUrls = useMediaUrls(covers);

  const stats = useMemo(
    () =>
      footprint.data
        ? profileStats(footprint.data.trips, footprint.data.steps, toISODate(new Date()))
        : undefined,
    [footprint.data],
  );
  const visited = useMemo(() => visitedCountries(footprint.data?.steps ?? []), [footprint.data]);
  // The newest year with a trip (this year once it has one).
  const wrappedYear = useMemo(
    () =>
      isMine ? wrappedYears(footprint.data?.trips ?? [], toISODate(new Date()))[0] : undefined,
    [isMine, footprint.data],
  );

  const name = personName(profile);
  const canFollowTrip = (trip: ProfileTrip) =>
    !isMine &&
    followStatus.data !== 'accepted' &&
    (trip.visibility === 'public' || trip.visibility === 'followers');

  const header = (
    <View className="gap-8 pb-4">
      <ProfileHeader profile={profile} isMine={isMine} />
      {locked ? (
        <EmptyState icon="lock-closed-outline" title={p.privateTitle} message={p.privateBody} />
      ) : (
        <>
          <StatsRow stats={stats} />
          {footprint.isError ? (
            <Text tone="muted" onPress={() => void footprint.refetch()}>
              {p.worldLoadError} {p.retry}
            </Text>
          ) : footprint.data ? (
            <WorldCard
              title={isMine ? p.myWorld : p.theirWorld(name)}
              steps={footprint.data.steps}
              visited={visited}
              isMine={isMine}
            />
          ) : (
            <Skeleton height={200} radius={16} />
          )}
          {isMine && wrappedYear ? (
            <Button
              label={strings.memories.wrappedYear(wrappedYear)}
              icon="sparkles-outline"
              accessibilityHint={strings.memories.wrappedHint}
              onPress={() =>
                router.push({ pathname: '/wrapped/[year]', params: { year: String(wrappedYear) } })
              }
            />
          ) : null}
          <Button
            label={strings.bucket.open}
            icon="star-outline"
            variant="secondary"
            accessibilityHint={strings.bucket.openHint}
            onPress={() =>
              router.push({ pathname: '/bucket/[userId]', params: { userId: profile.id } })
            }
          />
          <Text variant="heading">{p.tripsTitle}</Text>
        </>
      )}
    </View>
  );

  return (
    <FlashList
      data={locked ? [] : tripList}
      numColumns={2}
      keyExtractor={(trip) => trip.id}
      renderItem={({ item, index }) => (
        <View
          style={{
            paddingRight: index % 2 === 0 ? GAP / 2 : 0,
            paddingLeft: index % 2 === 1 ? GAP / 2 : 0,
            paddingBottom: GAP * 1.5,
          }}
        >
          <TripTile
            trip={item}
            coverUri={coverUrls.data?.[item.cover?.id ?? '']?.['sm.jpg']}
            canFollow={canFollowTrip(item)}
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]', params: { tripId: item.id } })
            }
          />
        </View>
      )}
      contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 40 }}
      onEndReached={() => {
        if (trips.hasNextPage && !trips.isFetchingNextPage) void trips.fetchNextPage();
      }}
      ListHeaderComponent={header}
      ListEmptyComponent={
        locked ? null : trips.isPending ? (
          <View className="flex-row gap-3" accessible accessibilityLabel={strings.ui.loading}>
            <View className="flex-1">
              <Skeleton height={200} radius={24} />
            </View>
            <View className="flex-1">
              <Skeleton height={200} radius={24} />
            </View>
          </View>
        ) : trips.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={strings.common.somethingWentWrong}
            actionLabel={p.retry}
            onAction={() => void trips.refetch()}
          />
        ) : (
          <EmptyState icon="albums-outline" title={isMine ? p.noTripsMine : p.noTripsTheirs} />
        )
      }
      ListFooterComponent={
        <View className="gap-6 pt-2">
          {trips.isFetchingNextPage ? <ActivityIndicator color={colors.accent} /> : null}
          {footer}
        </View>
      }
    />
  );
}
