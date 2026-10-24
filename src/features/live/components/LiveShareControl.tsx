import { useState } from 'react';
import { View } from 'react-native';

import { Button, Icon, Sheet, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { TrackingPermissionError } from '../../tracking/tracking';
import { formatTime } from '../../trips/dates';
import { useMyLiveShare, useStartLiveShare, useStopLiveShare } from '../api';
import { isLiveSupported } from '../share';
import { liveDurations, type LiveDuration } from '../types';

const t = strings.live;

type LiveShareControlProps = {
  tripId: string;
  /** The trip's last day is over: "until the trip ends" isn't offered. */
  tripEnded: boolean;
};

/** "Share live location" on a group trip's map, or "Sharing until …" with a one-tap stop. */
export function LiveShareControl({ tripId, tripEnded }: LiveShareControlProps) {
  if (!isLiveSupported) return null;
  return <Control tripId={tripId} tripEnded={tripEnded} />;
}

function Control({ tripId, tripEnded }: LiveShareControlProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const share = useMyLiveShare();
  const start = useStartLiveShare();
  const stop = useStopLiveShare();
  const [choosing, setChoosing] = useState(false);

  const here = share.data?.tripId === tripId;
  const elsewhere = !!share.data && !here;

  const begin = (duration: LiveDuration) => {
    setChoosing(false);
    start.mutate(
      { tripId, duration },
      {
        onSuccess: () => toast.show({ message: t.started, type: 'success' }),
        onError: (error) => {
          if (error instanceof TrackingPermissionError) {
            toast.show({
              message:
                error.reason === 'foreground'
                  ? strings.tracking.needsLocation
                  : strings.tracking.needsAlways,
              type: 'error',
              duration: 6000,
            });
          } else {
            const ended = (error as { message?: string }).message === 'trip_ended';
            toast.show({ message: ended ? t.tripEnded : t.startFailed, type: 'error' });
          }
        },
      },
    );
  };

  const end = () =>
    stop.mutate(undefined, {
      onSuccess: () => toast.show({ message: t.stopped }),
      onError: () => toast.show({ message: t.stopFailed, type: 'error', duration: 6000 }),
    });

  if (here && share.data) {
    return (
      <View
        className="flex-row items-center gap-2 self-start rounded-full bg-surface py-1 pl-4 pr-1"
        accessibilityLiveRegion="polite"
      >
        <Icon name="radio-outline" size={16} color={colors.accent} />
        <Text variant="caption">{t.sharingUntil(formatTime(new Date(share.data.expiresAt)))}</Text>
        <Button label={t.stop} variant="secondary" loading={stop.isPending} onPress={end} />
      </View>
    );
  }

  return (
    <>
      <View className="self-start">
        <Button
          label={t.share}
          icon="radio-outline"
          variant="secondary"
          loading={start.isPending}
          onPress={() => setChoosing(true)}
        />
      </View>
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title={t.sheetTitle}>
        <View className="gap-3">
          <Text tone="muted">{t.sheetBody}</Text>
          {elsewhere ? (
            <Text variant="caption" tone="danger">
              {t.otherTrip}
            </Text>
          ) : null}
          {liveDurations
            .filter((duration) => !(tripEnded && duration === 'trip_end'))
            .map((duration) => (
              <Button
                key={duration}
                label={t.durations[duration]}
                variant={duration === 'hour' ? 'primary' : 'secondary'}
                fullWidth
                onPress={() => begin(duration)}
              />
            ))}
          <View className="flex-row items-center gap-2 pt-1">
            <Icon name="shield-checkmark-outline" size={16} color={colors.inkMuted} />
            <Text variant="caption" tone="muted" className="flex-1">
              {t.safetyTip}
            </Text>
          </View>
        </View>
      </Sheet>
    </>
  );
}
