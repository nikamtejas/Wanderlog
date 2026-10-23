import { View } from 'react-native';

import { Icon, PhotoCard, PressableScale, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { FollowTripButton } from '../../social/components/FollowButton';
import { formatDate } from '../../trips/dates';
import type { ProfileTrip } from '../types';

const p = strings.profile;
const ASPECT = 4 / 5;

type TripTileProps = {
  trip: ProfileTrip;
  /** Small resized cover (sm.jpg), never the original. */
  coverUri: string | undefined;
  /** "Follow this trip only" on other people's trips that can be followed. */
  canFollow: boolean;
  onPress: () => void;
};

export function TripTile({ trip, coverUri, canFollow, onPress }: TripTileProps) {
  const { colors, shadows } = useTheme();
  const dates = strings.trips.dateRange(
    formatDate(trip.startDate),
    trip.endDate ? formatDate(trip.endDate) : null,
  );
  const ongoing = trip.endDate === null;

  return (
    <View className="gap-2">
      <View>
        {coverUri ? (
          <PhotoCard
            source={coverUri}
            title={trip.title}
            subtitle={dates}
            aspectRatio={ASPECT}
            onPress={onPress}
          />
        ) : (
          <PressableScale
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${trip.title}, ${dates}`}
            className="justify-between overflow-hidden rounded-xl bg-accent-soft p-4"
            style={{ aspectRatio: ASPECT, boxShadow: shadows.md }}
          >
            <Icon name="map-outline" size={28} color={colors.accent} />
            <View className="gap-0.5">
              <Text variant="heading" numberOfLines={2}>
                {trip.title}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {dates}
              </Text>
            </View>
          </PressableScale>
        )}
        {ongoing ? (
          <View
            className="absolute left-3 top-3 flex-row items-center gap-1 rounded-full bg-surface px-2.5 py-1"
            pointerEvents="none"
          >
            <View className="h-2 w-2 rounded-full bg-accent" />
            <Text variant="caption">{p.travellingNow}</Text>
          </View>
        ) : null}
      </View>
      {canFollow ? <FollowTripButton tripId={trip.id} /> : null}
    </View>
  );
}
