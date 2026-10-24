import { router } from 'expo-router';
import { View } from 'react-native';

import { Card, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { formatCounts, formatEventWhen, formatSpots } from '../format';
import { kindIcons } from '../kinds';
import type { TravelEvent } from '../types';

const s = strings.events;

/** One event in a list: kind, title, when, where, counts, and my answer. Tap opens it. */
export function EventCard({ event, isHost }: { event: TravelEvent; isHost: boolean }) {
  const { colors } = useTheme();
  const spots = formatSpots(event);
  const badge = isHost
    ? s.hosting
    : event.myStatus && event.myStatus !== 'declined'
      ? s.myStatus[event.myStatus]
      : null;
  const where = event.placeName ?? event.city;

  return (
    <Card
      accessibilityLabel={[event.title, formatEventWhen(event), where].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/events/[eventId]', params: { eventId: event.id } })}
    >
      <View className="flex-row gap-4">
        <View className="h-12 w-12 items-center justify-center rounded-full bg-accent-soft">
          <Icon name={kindIcons[event.kind]} color={colors.accent} />
        </View>
        <View className="flex-1 gap-1">
          <Text variant="caption" tone="accent">
            {formatEventWhen(event)}
          </Text>
          <Text variant="heading" numberOfLines={2}>
            {event.title}
          </Text>
          {where ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {where}
            </Text>
          ) : null}
          <Text variant="caption" tone="muted">
            {spots ? `${formatCounts(event)} · ${spots}` : formatCounts(event)}
          </Text>
          {event.cancelledAt ? (
            <Text variant="caption" tone="danger">
              {s.cancelledBanner}
            </Text>
          ) : badge ? (
            <Text
              variant="caption"
              tone={event.myStatus === 'going' || isHost ? 'accent' : 'muted'}
            >
              {badge}
            </Text>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
