import { router } from 'expo-router';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, IconButton, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { useMyMembership, useTripMembers } from '../groups/api';
import { useTripLiveLocations } from '../live/api';
import { LiveShareControl } from '../live/components/LiveShareControl';
import { liveSelectionId, minutesAgo, toLiveMembers } from '../live/members';
import type { LiveMember } from '../live/types';
import { useNow } from '../live/useNow';
import { groupStepsByDay, toTimelineRows } from '../steps/grouping';
import type { Step } from '../steps/types';
import { useTrip } from '../trips/api';
import { formatTime, toISODate } from '../trips/dates';
import { useMediaUrls } from '../media/api';
import type { MediaUrls } from '../media/types';
import { useStepCovers, useTripMapSteps } from './api';
import type { StepCover } from './pins';
import { dayColor } from './geojson';
import { MapUnavailable } from './MapUnavailable';
import { isMapSupported } from './support';

// Loaded only when maps are supported, so Expo Go never evaluates the native module.
const TripMap = lazy(() => import('./TripMap').then((module) => ({ default: module.TripMap })));

const m = strings.map;

export function TripMapScreen({ tripId }: { tripId: string }) {
  const insets = useSafeAreaInsets();
  const trip = useTrip(tripId);
  const steps = useTripMapSteps(tripId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const live = useLiveMembers(tripId);
  // Pins and the preview card both show each step's first photo.
  const covers = useStepCovers(tripId, isMapSupported && (steps.data?.length ?? 0) > 0);
  const coverList = useMemo(() => Object.values(covers.data ?? {}), [covers.data]);
  const coverUrls = useMediaUrls(coverList);
  const tripEnded = !!trip.data?.end_date && trip.data.end_date < toISODate(new Date());

  const content = !isMapSupported ? (
    <MapUnavailable />
  ) : trip.isPending || steps.isPending ? (
    <Loading />
  ) : !trip.data || steps.isError ? (
    <View className="flex-1 justify-center">
      <EmptyState
        icon="cloud-offline-outline"
        title={m.loadError}
        actionLabel={strings.trips.retry}
        onAction={() => void steps.refetch()}
      />
    </View>
  ) : steps.data.length === 0 && live.members.length === 0 ? (
    <View className="flex-1 justify-center">
      <EmptyState icon="location-outline" title={m.noStepsTitle} message={m.noStepsBody} />
    </View>
  ) : (
    <>
      <Suspense fallback={<Loading />}>
        <TripMap
          steps={steps.data}
          tripStart={trip.data.start_date}
          selectedId={selectedId}
          onSelect={setSelectedId}
          live={live.members}
          covers={covers.data}
          coverUrls={coverUrls.data}
        />
      </Suspense>
      <LivePreview
        members={live.members}
        selectedId={selectedId}
        onClose={() => setSelectedId(null)}
      />
      <StepPreview
        steps={steps.data}
        tripStart={trip.data.start_date}
        selectedId={selectedId}
        covers={covers.data}
        coverUrls={coverUrls.data}
        onClose={() => setSelectedId(null)}
      />
    </>
  );

  return (
    <View className="flex-1 bg-canvas">
      {content}
      {/* Floating so the map can fill the whole screen. */}
      <View
        className="absolute left-4 right-4 flex-row items-center gap-2"
        style={{ top: insets.top + 8 }}
        pointerEvents="box-none"
      >
        <IconButton
          icon="chevron-back"
          variant="filled"
          accessibilityLabel={strings.trips.back}
          onPress={() => router.back()}
        />
        {trip.data ? (
          <View className="flex-1 rounded-full bg-surface px-4 py-2">
            <Text variant="bodyStrong" numberOfLines={1}>
              {trip.data.title}
            </Text>
          </View>
        ) : null}
      </View>
      {live.isGroupMember && isMapSupported ? (
        <View
          className="absolute left-4 right-4 gap-2"
          style={{ top: insets.top + 64 }}
          pointerEvents="box-none"
        >
          <LiveShareControl tripId={tripId} tripEnded={tripEnded} />
          {live.members.length > 0 ? (
            <Text variant="caption" className="self-start rounded-full bg-surface px-3 py-1">
              {strings.live.membersLive(live.members.length)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Members sharing live, only on trips I've joined with at least one other person. */
function useLiveMembers(tripId: string) {
  const myId = useAuth().session?.user.id;
  const membership = useMyMembership(tripId);
  const isJoined = membership.data?.status === 'joined';
  const roster = useTripMembers(tripId);
  const isGroupMember = isJoined && (roster.data?.length ?? 0) > 1;
  const locations = useTripLiveLocations(tripId, isGroupMember && isMapSupported);
  // Ticks so a share that expires while the map is open disappears.
  const now = useNow();
  const members = useMemo(
    () => toLiveMembers(locations.data ?? [], roster.data ?? [], myId, now),
    [locations.data, roster.data, myId, now],
  );
  return { isGroupMember, members };
}

function LivePreview({
  members,
  selectedId,
  onClose,
}: {
  members: readonly LiveMember[];
  selectedId: string | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const now = useNow();
  const member = members.find((m) => liveSelectionId(m.userId) === selectedId);
  if (!member) return null;
  const updated = strings.live.updated(minutesAgo(member.recordedAt, now));

  return (
    <View className="absolute left-4 right-4" style={{ bottom: insets.bottom + 40 }}>
      <Card accessibilityLabel={strings.live.markerLabel(member.name, updated)}>
        <View className="flex-row items-center gap-3">
          <View className="h-3 w-3 rounded-full" style={{ backgroundColor: member.color }} />
          <View className="flex-1 gap-0.5">
            <Text variant="heading" numberOfLines={1}>
              {member.isMe ? strings.live.you : member.name}
            </Text>
            <Text variant="caption" tone="muted">
              {updated}
            </Text>
          </View>
          <IconButton
            icon="close"
            variant="plain"
            accessibilityLabel={m.closePreview}
            onPress={onClose}
          />
        </View>
      </Card>
    </View>
  );
}

function Loading() {
  const { colors } = useTheme();
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator color={colors.accent} accessibilityLabel={m.loading} />
    </View>
  );
}

type StepPreviewProps = {
  steps: readonly Step[];
  tripStart: string;
  selectedId: string | null;
  covers: Readonly<Record<string, StepCover>> | undefined;
  coverUrls: Readonly<Record<string, MediaUrls>> | undefined;
  onClose: () => void;
};

/** Card for the tapped marker, with the same day and number the map shows, and its photo. */
function StepPreview({
  steps,
  tripStart,
  selectedId,
  covers,
  coverUrls,
  onClose,
}: StepPreviewProps) {
  const insets = useSafeAreaInsets();
  const rows = useMemo(() => toTimelineRows(groupStepsByDay(steps, tripStart)), [steps, tripStart]);

  let day = 0;
  let selected: { step: Step; number: number; day: number } | null = null;
  for (const row of rows) {
    if (row.type === 'day') day = row.dayNumber;
    else if (row.step.id === selectedId) selected = { step: row.step, number: row.number, day };
  }
  if (!selected) return null;

  const { step, number } = selected;
  const title = step.title ?? step.placeName ?? strings.steps.stepNumber(number);
  const cover = covers?.[step.id];
  const photoUri = cover ? coverUrls?.[cover.id]?.['md.jpg'] : undefined;

  return (
    <View className="absolute left-4 right-4" style={{ bottom: insets.bottom + 40 }}>
      <Card>
        {photoUri && cover ? (
          // The step's photo leads the card, like the pin it came from.
          <Image
            source={{ uri: photoUri, cacheKey: `${cover.id}/md.jpg` }}
            contentFit="cover"
            transition={200}
            style={{ height: 140, borderRadius: 12, marginBottom: 12 }}
            accessible={false}
          />
        ) : null}
        <View className="gap-1">
          <View className="flex-row items-center gap-2">
            {/* The caption names the day too, so color is never the only cue. */}
            <View
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: dayColor(selected.day) }}
            />
            <Text variant="caption" tone="muted" className="flex-1">
              {m.stepPreview(selected.day, number)} · {formatTime(new Date(step.arrivedAt))}
            </Text>
            <IconButton
              icon="close"
              variant="plain"
              accessibilityLabel={m.closePreview}
              onPress={onClose}
            />
          </View>
          <Text variant="heading" numberOfLines={1}>
            {title}
          </Text>
          {step.story ? (
            <Text tone="muted" numberOfLines={2}>
              {step.story}
            </Text>
          ) : null}
          <View className="pt-2">
            <Button
              label={m.openStep}
              variant="secondary"
              icon="create-outline"
              onPress={() =>
                router.push({
                  pathname: '/steps/[stepId]',
                  params: { stepId: step.id, tripId: step.tripId },
                })
              }
            />
          </View>
        </View>
      </Card>
    </View>
  );
}
