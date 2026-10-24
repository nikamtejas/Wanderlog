import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Linking, Switch, View } from 'react-native';

import { Button, Card, Chip, IconButton, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { Step } from '../../steps/types';
import { formatTime } from '../../trips/dates';
import {
  useDismissStop,
  useStartTracking,
  useStopPlace,
  useStopSuggestions,
  useStopTracking,
  useSyncTrack,
  useTrackingStatus,
} from '../api';
import { stopKey } from '../stops';
import { isTrackingSupported, TrackingPermissionError } from '../tracking';
import type { Stop, TrackingMode } from '../types';

const t = strings.tracking;

function formatStay(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return minutes < 60 ? t.minutes(minutes) : t.hours(Math.floor(minutes / 60), minutes % 60);
}

/** On/off switch, battery saver and stop suggestions for the trip owner. */
export function TrackingCard({ tripId, steps }: { tripId: string; steps: readonly Step[] }) {
  if (!isTrackingSupported) return null;
  return <TrackingControls tripId={tripId} steps={steps} />;
}

function TrackingControls({ tripId, steps }: { tripId: string; steps: readonly Step[] }) {
  const { colors } = useTheme();
  const toast = useToast();
  const status = useTrackingStatus();
  const start = useStartTracking();
  const stop = useStopTracking();
  const sync = useSyncTrack();

  const session = status.data?.session ?? null;
  const here = session?.tripId === tripId;
  const mode: TrackingMode = here ? session.mode : 'normal';
  const pending = status.data?.pending ?? 0;
  const busy = start.isPending || stop.isPending;

  // Upload what the background task couldn't (e.g. it was offline) when the app opens.
  const { mutate: syncNow } = sync;
  useEffect(() => {
    syncNow();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncNow();
    });
    return () => subscription.remove();
  }, [syncNow]);

  const turnOn = (nextMode: TrackingMode) =>
    start.mutate(
      { tripId, mode: nextMode },
      {
        onSuccess: () => toast.show({ message: t.started, type: 'success' }),
        onError: (error) => {
          if (error instanceof TrackingPermissionError) {
            toast.show({
              message: error.reason === 'foreground' ? t.needsLocation : t.needsAlways,
              type: 'error',
              duration: 6000,
            });
          } else {
            toast.show({ message: t.startFailed, type: 'error' });
          }
        },
      },
    );

  const toggle = (on: boolean) =>
    on
      ? turnOn(mode)
      : stop.mutate(undefined, { onSuccess: () => toast.show({ message: t.stopped }) });

  const statusLine = !here
    ? session
      ? t.otherTrip
      : null
    : status.data?.running
      ? t.on
      : t.paused;

  return (
    <View className="gap-3 pt-4">
      <Card>
        <View className="gap-3">
          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-1">
              <Text variant="label">{t.title}</Text>
              <Text variant="caption" tone="muted">
                {t.body}
              </Text>
            </View>
            <Switch
              value={here}
              onValueChange={toggle}
              disabled={busy || status.isPending}
              accessibilityLabel={t.switchLabel}
              trackColor={{ true: colors.accent, false: colors.line }}
            />
          </View>
          {statusLine ? (
            <Text variant="caption" tone={here && !status.data?.running ? 'danger' : 'default'}>
              {statusLine}
            </Text>
          ) : null}
          {here && !status.data?.running ? (
            <Button
              label={t.openSettings}
              icon="settings-outline"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
          {here ? (
            <View className="gap-1">
              <View className="flex-row">
                <Chip
                  label={t.batterySaver}
                  icon="battery-half-outline"
                  selected={mode === 'saver'}
                  onPress={busy ? undefined : () => turnOn(mode === 'saver' ? 'normal' : 'saver')}
                />
              </View>
              <Text variant="caption" tone="muted">
                {t.batterySaverHint}
              </Text>
            </View>
          ) : null}
          {pending > 0 ? (
            <View className="flex-row items-center justify-between gap-3">
              <Text variant="caption" tone="muted">
                {t.pending(pending)}
              </Text>
              <Button
                label={t.uploadNow}
                variant="ghost"

                loading={sync.isPending}
                onPress={() =>
                  sync.mutate(undefined, {
                    onSuccess: () => toast.show({ message: t.uploaded, type: 'success' }),
                    onError: () => toast.show({ message: t.uploadFailed, type: 'error' }),
                  })
                }
              />
            </View>
          ) : null}
        </View>
      </Card>
      <StopSuggestions tripId={tripId} steps={steps} live={here} />
    </View>
  );
}

function StopSuggestions({
  tripId,
  steps,
  live,
}: {
  tripId: string;
  steps: readonly Step[];
  live: boolean;
}) {
  const suggestions = useStopSuggestions(tripId, steps, live);
  const dismiss = useDismissStop(tripId);
  const stops = suggestions.data?.slice(0, 3) ?? [];
  if (stops.length === 0) return null;

  return (
    <View className="gap-2">
      <Text variant="label">{t.suggestionsTitle}</Text>
      {stops.map((stop) => (
        <StopRow
          key={stopKey(stop)}
          tripId={tripId}
          stop={stop}
          onDismiss={() => dismiss.mutate(stopKey(stop))}
        />
      ))}
    </View>
  );
}

function StopRow({
  tripId,
  stop,
  onDismiss,
}: {
  tripId: string;
  stop: Stop;
  onDismiss: () => void;
}) {
  const place = useStopPlace(stop);
  const name = place.data?.name ?? t.stopPlace;
  const detail = t.stoppedFor(
    formatTime(new Date(stop.arrivedAt)),
    formatStay(stop.leftAt - stop.arrivedAt),
  );

  const addStep = () =>
    router.push({
      pathname: '/steps/new',
      params: {
        tripId,
        lat: String(stop.lat),
        lng: String(stop.lng),
        arrivedAt: new Date(stop.arrivedAt).toISOString(),
        placeName: name,
        countryCode: place.data?.countryCode ?? '',
      },
    });

  return (
    <Card>
      <View className="flex-row items-center gap-3">
        <View className="flex-1 gap-1">
          <Text variant="label" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" tone="muted">
            {detail}
          </Text>
        </View>
        <Button label={t.addAsStep} variant="secondary" onPress={addStep} />
        <IconButton
          icon="close"
          variant="plain"
          accessibilityLabel={t.dismiss}
          onPress={onDismiss}
        />
      </View>
    </Card>
  );
}
