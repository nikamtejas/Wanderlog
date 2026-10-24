import { View } from 'react-native';

import { Card, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useIsUnsynced } from '../../offline/useUnsynced';
import { formatDate } from '../dates';
import type { Trip } from '../types';
import { visibilityIcon } from './VisibilityPicker';

const t = strings.trips;

type TripCardProps = { trip: Trip; onPress: () => void };

export function TripCard({ trip, onPress }: TripCardProps) {
  const { colors } = useTheme();
  const unsynced = useIsUnsynced(trip.id);
  const visibility = trip.visibility === 'public' ? 'public' : 'private';
  const dates = t.dateRange(
    formatDate(trip.start_date),
    trip.end_date ? formatDate(trip.end_date) : null,
  );

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={[trip.title, dates, t.stepCount(trip.stepCount)]
        .concat(unsynced ? [strings.offline.notSynced] : [])
        .join('. ')}
      className={unsynced ? 'opacity-70' : ''}
    >
      <View className="flex-row items-center gap-4">
        {/* Placeholder until covers arrive with photos (T-2.1). */}
        <View className="h-16 w-16 items-center justify-center rounded-md bg-accent-soft">
          <Icon name="map-outline" size={28} color={colors.accent} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="heading" numberOfLines={1}>
            {trip.title}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {dates}
          </Text>
          <View className="mt-1 flex-row items-center gap-3">
            <Text variant="caption" tone="muted">
              {t.stepCount(trip.stepCount)}
            </Text>
            <View className="flex-row items-center gap-1">
              <Icon name={visibilityIcon(visibility)} size={14} color={colors.inkMuted} />
              <Text variant="caption" tone="muted">
                {strings.visibility[visibility]}
              </Text>
            </View>
          </View>
        </View>
        <Icon
          name={unsynced ? 'cloud-upload-outline' : 'chevron-forward'}
          size={18}
          color={colors.inkMuted}
        />
      </View>
    </Card>
  );
}
