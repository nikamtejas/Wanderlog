import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Icon, PressableScale, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { personName } from '../../social/people';
import { compactCount, exploreBadge, flagEmoji, tripDays } from '../logic';
import type { ExploreSort, ExploreTrip } from '../types';

const x = strings.explore;
/** Flags shown before "+N". */
const MAX_FLAGS = 4;
/** Dark glass that reads on any photo. */
const GLASS = 'rgba(18, 23, 20, 0.62)';

type ExploreTripCardProps = {
  trip: ExploreTrip;
  sort: ExploreSort;
  /** Resized cover (md.jpg), never the original. */
  coverUri: string | undefined;
};

/** A public trip on Explore: the cover is the hero, then title, who, where and how loved. */
export const ExploreTripCard = memo(function ExploreTripCard({
  trip,
  sort,
  coverUri,
}: ExploreTripCardProps) {
  const { colors } = useTheme();
  const name = personName(trip.owner);
  const badge = exploreBadge(trip, sort);
  const likes = compactCount(trip.likeCount);
  const flags = trip.countries.slice(0, MAX_FLAGS).map(flagEmoji).join(' ');
  const extraCountries = trip.countries.length - MAX_FLAGS;

  const openTrip = () => router.push({ pathname: '/trips/[tripId]', params: { tripId: trip.id } });
  const openProfile = () =>
    router.push({ pathname: '/people/[userId]', params: { userId: trip.owner.id } });

  return (
    // Capped width so tablets and the web don't get a billboard-sized card.
    <View className="w-full max-w-[640px] gap-3 self-center pb-8">
      <PressableScale
        onPress={openTrip}
        accessibilityRole="button"
        accessibilityLabel={x.cardLabel(trip.title, name, x.likes(trip.likeCount))}
        accessibilityHint={x.openTripHint}
        className="overflow-hidden rounded-3xl bg-accent-soft"
        style={{ aspectRatio: 4 / 3 }}
      >
        {coverUri && trip.cover ? (
          <Image
            source={{ uri: coverUri, cacheKey: `${trip.cover.id}/md.jpg` }}
            contentFit="cover"
            transition={200}
            recyclingKey={trip.id}
            style={StyleSheet.absoluteFill}
            accessible={false}
          />
        ) : (
          // No public photo yet: the flags carry the card.
          <View className="items-center justify-center gap-2" style={StyleSheet.absoluteFill}>
            <Icon name="map-outline" size={36} color={colors.accent} />
            {flags ? <Text style={{ fontSize: 28, lineHeight: 36 }}>{flags}</Text> : null}
          </View>
        )}

        {badge ? (
          <View
            className="absolute left-3 top-3 flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
            style={{ backgroundColor: badge.kind === 'mostLiked' ? colors.accent : GLASS }}
          >
            <Icon
              name={badge.kind === 'mostLiked' ? 'trophy' : 'flame'}
              size={14}
              color="#FFFFFF"
            />
            <Text variant="label" tone="inverse">
              {badge.kind === 'mostLiked' ? x.mostLiked(badge.rank) : x.trendingBadge(badge.rank)}
            </Text>
          </View>
        ) : null}

        <View
          className="absolute bottom-3 right-3 flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
          style={{ backgroundColor: GLASS }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name="heart" size={15} color="#FF6B6B" />
          <Text variant="label" tone="inverse">
            {likes}
          </Text>
        </View>
      </PressableScale>

      <View className="gap-1.5 px-1">
        <Text variant="title" numberOfLines={2} onPress={openTrip} accessible={false}>
          {trip.title}
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={x.by(name)}
          accessibilityHint={x.openProfileHint}
          onPress={openProfile}
          hitSlop={6}
          className="flex-row items-center gap-2 self-start"
        >
          <Avatar name={name} uri={trip.owner.avatarUrl} size="sm" />
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
          </Text>
        </Pressable>
        <View className="flex-row flex-wrap items-center gap-x-2">
          {flags ? (
            <Text accessible={false}>
              {flags}
              {extraCountries > 0 ? (
                <Text variant="caption" tone="muted">
                  {` ${x.moreCountries(extraCountries)}`}
                </Text>
              ) : null}
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {[x.days(tripDays(trip)), x.steps(trip.stepCount)].join(' · ')}
          </Text>
        </View>
        {trip.description ? (
          <Text tone="muted" numberOfLines={2}>
            {trip.description}
          </Text>
        ) : null}
      </View>
    </View>
  );
});
