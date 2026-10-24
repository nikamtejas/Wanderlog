import { View } from 'react-native';

import { Card, Chip, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../../auth/AuthProvider';
import { useRsvp } from '../api';
import { eventErrorReason, rsvpAvailability } from '../rules';
import type { RsvpChoice, TravelEvent } from '../types';

const s = strings.events;
const CHOICES: RsvpChoice[] = ['going', 'maybe', 'declined'];

/**
 * Going / Maybe / Can't go. The database decides where "going" lands (a spot, the waitlist,
 * or a request for the host), and the toast says which.
 */
export function RsvpCard({ event }: { event: TravelEvent }) {
  const toast = useToast();
  const myId = useAuth().session?.user.id;
  const rsvp = useRsvp(event.id);
  const availability = rsvpAvailability(event, myId);
  const status = event.myStatus;
  // While waiting (waitlist, request), "going" is the choice already made.
  const selected: RsvpChoice | null =
    status === 'waitlist' || status === 'requested' ? 'going' : status;

  const answer = (choice: RsvpChoice) => {
    if (choice === selected) return;
    rsvp.mutate(choice, {
      onSuccess: (result) => toast.show({ message: s.rsvpResult[result], type: 'success' }),
      onError: (error) => toast.show({ message: s.errors[eventErrorReason(error)], type: 'error' }),
    });
  };

  if (availability === 'removed' || (availability === 'closed' && !status)) {
    return (
      <Card>
        <Text tone="muted">{availability === 'removed' ? s.removedNote : s.closedNote}</Text>
      </Card>
    );
  }

  return (
    <Card>
      <View className="gap-3">
        <Text variant="heading">{s.rsvpTitle}</Text>
        {status ? (
          <Text tone={status === 'going' ? 'accent' : 'muted'} accessibilityLiveRegion="polite">
            {s.myStatus[status]}
          </Text>
        ) : null}
        {availability === 'open' ? (
          <View className="flex-row flex-wrap gap-2">
            {CHOICES.map((choice) => (
              <Chip
                key={choice}
                label={
                  choice === 'going' && event.requiresApproval && !status
                    ? s.askToJoin
                    : s.rsvp[choice]
                }
                selected={selected === choice}
                onPress={rsvp.isPending ? undefined : () => answer(choice)}
              />
            ))}
          </View>
        ) : status && status !== 'declined' ? (
          // After the start you can still say you won't come.
          <Chip label={s.rsvp.declined} onPress={() => answer('declined')} />
        ) : (
          <Text variant="caption" tone="muted">
            {s.closedNote}
          </Text>
        )}
      </View>
    </Card>
  );
}
