import { Button, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../../auth/AuthProvider';
import {
  useFollow,
  useFollowTrip,
  useFollowStatus,
  useTripFollowStatus,
  useUnfollow,
  useUnfollowTrip,
} from '../api';
import { followState, personName } from '../people';
import type { Person } from '../types';

const s = strings.social;

/**
 * Follow / Requested / Following for one person. Tapping Requested cancels the request,
 * tapping Following unfollows. Renders nothing for yourself. Reusable on profiles (P-3.1).
 */
export function FollowButton({ person }: { person: Person }) {
  const toast = useToast();
  const myId = useAuth().session?.user.id;
  const status = useFollowStatus(person.id);
  const follow = useFollow();
  const unfollow = useUnfollow();
  const state = followState(status.data, person.id === myId);
  const name = personName(person);
  const onError = () => toast.show({ message: s.actionFailed, type: 'error' });

  if (state === 'self') return null;
  if (state === 'none') {
    return (
      <Button
        label={s.follow}
        loading={status.isPending}
        accessibilityHint={s.followHint(name)}
        onPress={() => follow.mutate(person, { onError })}
      />
    );
  }
  return (
    <Button
      label={state === 'following' ? s.followingButton : s.requested}
      variant="secondary"
      accessibilityHint={state === 'following' ? s.unfollowHint(name) : s.cancelRequestHint(name)}
      onPress={() => unfollow.mutate(person.id, { onError })}
    />
  );
}

/** Follow just one trip (P-3.x places it on other people's trips). */
export function FollowTripButton({ tripId }: { tripId: string }) {
  const toast = useToast();
  const status = useTripFollowStatus(tripId);
  const follow = useFollowTrip();
  const unfollow = useUnfollowTrip();
  const onError = () => toast.show({ message: s.actionFailed, type: 'error' });

  if (!status.data) {
    return (
      <Button
        label={s.followTrip}
        icon="bookmark-outline"
        loading={status.isPending || follow.isPending}
        onPress={() => follow.mutate(tripId, { onError })}
      />
    );
  }
  return (
    <Button
      label={status.data === 'accepted' ? s.followingTrip : s.requestedTrip}
      variant="secondary"
      icon="bookmark"
      loading={unfollow.isPending}
      onPress={() => unfollow.mutate(tripId, { onError })}
    />
  );
}
