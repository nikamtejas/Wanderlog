import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  useTheme,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { useMyMembership } from '../groups/api';
import { TripGroupButton } from '../groups/components/TripGroupButton';
import { canContribute, canManage } from '../groups/roles';
import { AddMedia } from '../media/components/AddMedia';
import { ShareTripButton } from '../share/components/ShareTripButton';
import { usePerson } from '../social/api';
import { FollowTripButton } from '../social/components/FollowButton';
import { personName } from '../social/people';
import { MediaStrip } from '../media/components/MediaStrip';
import { useTripSteps } from '../steps/api';
import { StepRow } from '../steps/components/StepRow';
import { groupStepsByDay, toTimelineRows, type TimelineRow } from '../steps/grouping';
import type { Step } from '../steps/types';
import { TemplateSheet } from '../planner/components/TemplateSheet';
import { TrackingCard } from '../tracking/components/TrackingCard';
import { useTrip } from './api';
import { ScreenHeader } from './components/ScreenHeader';
import { visibilityIcon } from './components/VisibilityPicker';
import { formatDate, formatDay } from './dates';
import type { Trip } from './types';

const t = strings.trips;

/** What I may do on this trip: the database still decides, this only hides what would fail. */
export type TripAccess = { contribute: boolean; manage: boolean; outsider: boolean };

export function useTripAccess(trip: Trip | null | undefined): TripAccess {
  const myId = useAuth().session?.user.id;
  const membership = useMyMembership(trip?.id ?? '');
  const isOwner = !!trip && trip.owner_id === myId;
  const role = membership.data?.status === 'joined' ? membership.data.role : null;
  return {
    contribute: isOwner || canContribute(role),
    manage: isOwner || canManage(role),
    outsider: !!trip && !isOwner && !role,
  };
}

export function TripDetailScreen({ tripId }: { tripId: string }) {
  const tripQuery = useTrip(tripId);
  const trip = tripQuery.data;
  const access = useTripAccess(trip);
  const myId = useAuth().session?.user.id;
  const isOwner = !!trip && trip.owner_id === myId;

  const edit = () => router.push({ pathname: '/trips/[tripId]/edit', params: { tripId } });

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader
        leading="back"
        leadingLabel={t.back}
        trailing={
          trip && (isOwner || access.manage) ? (
            <View className="flex-row items-center">
              {isOwner ? <ShareTripButton trip={trip} /> : null}
              {access.manage ? (
                <IconButton
                  icon="create-outline"
                  variant="plain"
                  accessibilityLabel={t.edit}
                  onPress={edit}
                />
              ) : null}
            </View>
          ) : null
        }
      />
      {tripQuery.isPending ? (
        <View className="gap-3 px-6 pt-2" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={40} width="70%" />
          <Skeleton height={18} width="45%" />
          <Skeleton height={88} radius={16} />
        </View>
      ) : trip ? (
        <Timeline trip={trip} access={access} isOwner={isOwner} />
      ) : tripQuery.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={strings.common.somethingWentWrong}
          actionLabel={t.retry}
          onAction={() => void tripQuery.refetch()}
        />
      ) : (
        <EmptyState icon="help-circle-outline" title={t.notFoundTitle} message={t.notFoundBody} />
      )}
    </SafeAreaView>
  );
}

function Timeline({ trip, access, isOwner }: { trip: Trip; access: TripAccess; isOwner: boolean }) {
  const { colors } = useTheme();
  const stepsQuery = useTripSteps(trip.id);
  const steps = useMemo(() => stepsQuery.data?.pages.flat() ?? [], [stepsQuery.data]);
  const rows = useMemo(
    () => toTimelineRows(groupStepsByDay(steps, trip.start_date)),
    [steps, trip.start_date],
  );

  const addStep = () => router.push({ pathname: '/steps/new', params: { tripId: trip.id } });

  return (
    <FlashList
      data={rows}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.type}
      renderItem={({ item }) => <TimelineItem row={item} tripId={trip.id} />}
      contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
      onEndReached={() => {
        if (stepsQuery.hasNextPage && !stepsQuery.isFetchingNextPage) {
          void stepsQuery.fetchNextPage();
        }
      }}
      ListHeaderComponent={
        <TripHeader
          trip={trip}
          steps={steps}
          access={access}
          isOwner={isOwner}
          onAddStep={addStep}
        />
      }
      ListEmptyComponent={
        stepsQuery.isPending ? (
          <View className="gap-3" accessible accessibilityLabel={strings.ui.loading}>
            <Skeleton height={72} radius={16} />
            <Skeleton height={72} radius={16} />
          </View>
        ) : stepsQuery.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={strings.common.somethingWentWrong}
            actionLabel={t.retry}
            onAction={() => void stepsQuery.refetch()}
          />
        ) : (
          <EmptyState icon="location-outline" title={t.noStepsTitle} message={t.noStepsBody} />
        )
      }
      ListFooterComponent={
        stepsQuery.isFetchingNextPage ? (
          <ActivityIndicator className="py-6" color={colors.accent} />
        ) : null
      }
    />
  );
}

function TripHeader({
  trip,
  steps,
  access,
  isOwner,
  onAddStep,
}: {
  trip: Trip;
  steps: readonly Step[];
  access: TripAccess;
  /** Only the owner records the trip's route (route_points is owner-only). */
  isOwner: boolean;
  onAddStep: () => void;
}) {
  const { colors } = useTheme();
  const visibility = trip.visibility === 'public' ? 'public' : 'private';
  const [copying, setCopying] = useState(false);

  return (
    <View className="gap-3 pb-4 pt-2">
      <Text variant="display">{trip.title}</Text>
      {access.outsider ? <OwnerLink ownerId={trip.owner_id} /> : null}
      <Text tone="muted">
        {t.dateRange(formatDate(trip.start_date), trip.end_date ? formatDate(trip.end_date) : null)}
      </Text>
      <View className="flex-row items-center gap-4">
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
      {trip.description ? <Text>{trip.description}</Text> : null}
      <View className="flex-row flex-wrap gap-2 pt-2">
        {access.contribute ? <Button label={t.addStep} icon="add" onPress={onAddStep} /> : null}
        <TripGroupButton trip={trip} isOnTrip={!access.outsider} />
        {access.outsider && (trip.visibility === 'public' || trip.visibility === 'followers') ? (
          <FollowTripButton tripId={trip.id} />
        ) : null}
        {trip.stepCount > 0 ? (
          <Button
            label={strings.map.viewOnMap}
            icon="map-outline"
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]/map', params: { tripId: trip.id } })
            }
          />
        ) : null}
        {!access.outsider ? (
          <Button
            label={strings.planner.open}
            icon="list-outline"
            variant="secondary"
            accessibilityHint={strings.planner.openHint}
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]/plan', params: { tripId: trip.id } })
            }
          />
        ) : null}
        {trip.visibility === 'public' && trip.stepCount > 0 ? (
          <Button
            label={strings.planner.useTemplate}
            icon="copy-outline"
            variant="secondary"
            accessibilityHint={strings.planner.useTemplateHint}
            onPress={() => setCopying(true)}
          />
        ) : null}
        {!access.outsider && trip.stepCount > 0 ? (
          <Button
            label={strings.book.open}
            icon="book-outline"
            variant="secondary"
            accessibilityHint={strings.book.openHint}
            onPress={() =>
              router.push({ pathname: '/trips/[tripId]/book', params: { tripId: trip.id } })
            }
          />
        ) : null}
      </View>
      {isOwner ? <TrackingCard tripId={trip.id} steps={steps} /> : null}
      <View className="gap-3 pt-4">
        <Text variant="label">{strings.media.sectionTitle}</Text>
        <MediaStrip tripId={trip.id} />
        {access.contribute ? <AddMedia trip={trip} steps={steps} /> : null}
      </View>
      <TemplateSheet trip={trip} visible={copying} onClose={() => setCopying(false)} />
    </View>
  );
}

/** "By Ana" under someone else's trip title; opens their profile. */
function OwnerLink({ ownerId }: { ownerId: string }) {
  const { colors } = useTheme();
  const owner = usePerson(ownerId);
  if (!owner.data) return null;
  const name = personName(owner.data);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={strings.social.openProfileHint}
      onPress={() => router.push({ pathname: '/people/[userId]', params: { userId: ownerId } })}
      className="min-h-11 flex-row items-center gap-2 self-start"
    >
      <Avatar name={name} uri={owner.data.avatarUrl} size="sm" />
      <Text variant="label">{strings.profile.byOwner(name)}</Text>
      <Icon name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

function TimelineItem({ row, tripId }: { row: TimelineRow; tripId: string }) {
  if (row.type === 'day') {
    return (
      // The day title is the header already; a header around it nests <h1>s on the web.
      <View className="flex-row items-baseline gap-2 pb-2 pt-5">
        <Text variant="heading">{t.dayLabel(row.dayNumber)}</Text>
        <Text variant="caption" tone="muted">
          {formatDay(row.date)}
        </Text>
      </View>
    );
  }
  return (
    <View className="pb-3">
      <StepRow
        step={row.step}
        number={row.number}
        onPress={() =>
          router.push({ pathname: '/steps/[stepId]', params: { stepId: row.step.id, tripId } })
        }
      />
    </View>
  );
}
