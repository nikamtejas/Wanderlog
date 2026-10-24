import { router } from 'expo-router';

import { Button, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { Trip } from '../../trips/types';
import { useMyMembership, useRequestToJoin, useRespondToInvitation } from '../api';
import { groupErrorReason } from '../roles';

const g = strings.groups;

/**
 * On the trip page: "Members" for people on the trip, "Ask to join" for outsiders on an open
 * trip (the owner or a co-organizer approves), "Request sent" while waiting.
 */
export function TripGroupButton({
  trip,
  isOnTrip,
}: {
  trip: Pick<Trip, 'id' | 'allow_join_requests'>;
  /** Owner or a joined member. */
  isOnTrip: boolean;
}) {
  const toast = useToast();
  const membership = useMyMembership(trip.id);
  const request = useRequestToJoin();
  const respond = useRespondToInvitation();
  const onError = (error: { code?: string; message?: string }) =>
    toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' });

  if (isOnTrip) {
    return (
      <Button
        label={g.members}
        icon="people-outline"
        variant="secondary"
        accessibilityHint={g.membersHint}
        onPress={() =>
          router.push({ pathname: '/trips/[tripId]/members', params: { tripId: trip.id } })
        }
      />
    );
  }
  if (membership.data?.status === 'invited') {
    return (
      <Button
        label={g.accept}
        icon="people-outline"
        loading={respond.isPending}
        onPress={() => respond.mutate({ tripId: trip.id, accept: true }, { onError })}
      />
    );
  }
  if (membership.data?.status === 'requested') {
    return (
      <Button
        label={g.requested}
        icon="time-outline"
        variant="secondary"
        disabled
        onPress={() => {}}
      />
    );
  }
  if (!trip.allow_join_requests || membership.isPending) return null;
  return (
    <Button
      label={g.requestToJoin}
      icon="person-add-outline"
      variant="secondary"
      loading={request.isPending}
      onPress={() =>
        request.mutate(trip.id, {
          onSuccess: () => toast.show({ message: g.requestedToast, type: 'success' }),
          onError,
        })
      }
    />
  );
}
