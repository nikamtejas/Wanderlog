import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { Button, Card, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { personName } from '../../social/people';
import { useMyInvitations, useRespondToInvitation } from '../api';
import { groupErrorReason } from '../roles';

const g = strings.groups;
/** Only the newest few here; more are rare. */
const SHOWN = 3;

/** Trips I've been invited to, with Join / Decline. Renders nothing when there are none. */
export function InvitationsCard() {
  const toast = useToast();
  const invitations = useMyInvitations();
  const respond = useRespondToInvitation();
  const list = useMemo(
    () => invitations.data?.pages.flat().slice(0, SHOWN) ?? [],
    [invitations.data],
  );
  if (list.length === 0) return null;

  return (
    <View className="pb-4">
      <Card>
        <View className="gap-4">
          <Text variant="heading">{g.invitationsTitle}</Text>
          {list.map((invite) => (
            <View key={invite.tripId} className="gap-2">
              <Text variant="bodyStrong">{invite.tripTitle}</Text>
              <Text variant="caption" tone="muted">
                {invite.invitedBy ? `${g.invitedBy(personName(invite.invitedBy))} ` : ''}
                {g.invitedAs(g.roles[invite.role])}
              </Text>
              <View className="flex-row gap-2">
                <Button
                  label={g.accept}
                  loading={respond.isPending && respond.variables?.tripId === invite.tripId}
                  onPress={() =>
                    respond.mutate(
                      { tripId: invite.tripId, accept: true },
                      {
                        onSuccess: () =>
                          router.push({
                            pathname: '/trips/[tripId]',
                            params: { tripId: invite.tripId },
                          }),
                        onError: (error) =>
                          toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' }),
                      },
                    )
                  }
                />
                <Button
                  label={g.decline}
                  variant="ghost"
                  onPress={() =>
                    respond.mutate(
                      { tripId: invite.tripId, accept: false },
                      {
                        onError: (error) =>
                          toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' }),
                      },
                    )
                  }
                />
              </View>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}
