import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  EmptyState,
  Icon,
  Sheet,
  Skeleton,
  Text,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { personName } from '../social/people';
import { ConfirmSheet } from '../trips/components/ConfirmSheet';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { useTrip } from '../trips/api';
import {
  useAnswerJoinRequest,
  useLeaveTrip,
  useMyMembership,
  usePendingMembers,
  useRemoveMember,
  useSetMemberRole,
  useTripMembers,
} from './api';
import { InviteSheet } from './components/InviteSheet';
import { MemberAvatar } from './components/MemberAvatar';
import { assignableRoles, canManage, canRemove, groupErrorReason, invitableRoles } from './roles';
import type { TripMember, TripRole } from './types';

const g = strings.groups;

type Row =
  | { type: 'section'; key: string; title: string }
  | { type: 'request' | 'member' | 'invited'; key: string; member: TripMember };

/** Who's on a group trip: the roster, join requests and open invitations, and the invite sheet. */
export function MembersScreen({ tripId }: { tripId: string }) {
  const trip = useTrip(tripId);
  const myId = useAuth().session?.user.id;
  const membership = useMyMembership(tripId);
  const isOwner = trip.data?.owner_id === myId;
  const myRole: TripRole | null = isOwner
    ? 'owner'
    : membership.data?.status === 'joined'
      ? membership.data.role
      : null;
  const manage = canManage(myRole);

  const members = useTripMembers(tripId);
  const requests = usePendingMembers(tripId, 'requested');
  const invited = usePendingMembers(tripId, 'invited');
  const [inviting, setInviting] = useState(false);
  const [selected, setSelected] = useState<TripMember | null>(null);
  const [leaving, setLeaving] = useState(false);
  const toast = useToast();
  const answer = useAnswerJoinRequest(tripId);
  const remove = useRemoveMember(tripId);
  const leave = useLeaveTrip();

  const fail = (error: { code?: string; message?: string }) =>
    toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' });

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const requested = manage ? (requests.data?.pages.flat() ?? []) : [];
    const pending = manage ? (invited.data?.pages.flat() ?? []) : [];
    if (requested.length > 0) {
      out.push({ type: 'section', key: 's-requests', title: g.requestsTitle });
      for (const m of requested) out.push({ type: 'request', key: `r-${m.person.id}`, member: m });
    }
    out.push({ type: 'section', key: 's-members', title: g.membersTitle });
    for (const m of members.data ?? [])
      out.push({ type: 'member', key: `m-${m.person.id}`, member: m });
    if (pending.length > 0) {
      out.push({ type: 'section', key: 's-invited', title: g.invitedTitle });
      for (const m of pending) out.push({ type: 'invited', key: `i-${m.person.id}`, member: m });
    }
    return out;
  }, [manage, members.data, requests.data, invited.data]);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader leading="back" leadingLabel={g.back} title={g.members} />
      {members.isPending ? (
        <View className="gap-3 px-6 pt-2" accessible accessibilityLabel={strings.ui.loading}>
          <Skeleton height={56} radius={16} />
          <Skeleton height={56} radius={16} />
          <Skeleton height={56} radius={16} />
        </View>
      ) : members.isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={g.loadError}
          actionLabel={g.retry}
          onAction={() => void members.refetch()}
        />
      ) : (
        <FlashList
          data={rows}
          keyExtractor={(row) => row.key}
          getItemType={(row) => row.type}
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}
          ListHeaderComponent={
            <View className="gap-2 pb-2 pt-2">
              <Text tone="muted">{g.memberCount(members.data.length)}</Text>
              {manage && trip.data ? (
                <Button
                  label={g.invite}
                  icon="person-add-outline"
                  onPress={() => setInviting(true)}
                />
              ) : null}
            </View>
          }
          renderItem={({ item }) =>
            item.type === 'section' ? (
              <Text variant="heading" className="pb-1 pt-6">
                {item.title}
              </Text>
            ) : (
              <MemberRow
                member={item.member}
                isMe={item.member.person.id === myId}
                actionable={
                  item.type === 'member' &&
                  item.member.person.id !== myId &&
                  (assignableRoles(myRole, item.member.role).length > 0 ||
                    canRemove(myRole, item.member.role, false))
                }
                onPress={() => setSelected(item.member)}
                trailing={
                  item.type === 'request' ? (
                    <>
                      <Button
                        label={g.approve}
                        onPress={() =>
                          answer.mutate(
                            { userId: item.member.person.id, approve: true },
                            { onError: fail },
                          )
                        }
                      />
                      <Button
                        label={g.decline}
                        variant="ghost"
                        onPress={() =>
                          answer.mutate(
                            { userId: item.member.person.id, approve: false },
                            { onError: fail },
                          )
                        }
                      />
                    </>
                  ) : item.type === 'invited' ? (
                    <Button
                      label={g.cancelInvite}
                      variant="ghost"
                      accessibilityHint={g.cancelInviteHint(personName(item.member.person))}
                      onPress={() => remove.mutate(item.member.person.id, { onError: fail })}
                    />
                  ) : null
                }
              />
            )
          }
          ListFooterComponent={
            myRole && myRole !== 'owner' ? (
              <View className="pt-8">
                <Button
                  label={g.leave}
                  variant="secondary"
                  icon="exit-outline"
                  onPress={() => setLeaving(true)}
                />
              </View>
            ) : null
          }
        />
      )}

      {trip.data ? (
        <InviteSheet
          tripId={tripId}
          tripTitle={trip.data.title}
          roles={invitableRoles(myRole)}
          visible={inviting}
          onClose={() => setInviting(false)}
        />
      ) : null}
      <MemberSheet
        tripId={tripId}
        myRole={myRole}
        member={selected}
        onClose={() => setSelected(null)}
      />
      <ConfirmSheet
        visible={leaving}
        title={g.leaveTitle}
        body={g.leaveBody}
        confirmLabel={g.leave}
        cancelLabel={g.cancel}
        loading={leave.isPending}
        onClose={() => setLeaving(false)}
        onConfirm={() =>
          leave.mutate(tripId, {
            onSuccess: () => {
              setLeaving(false);
              router.dismissTo('/trips');
            },
            onError: fail,
          })
        }
      />
    </SafeAreaView>
  );
}

type MemberRowProps = {
  member: TripMember;
  isMe: boolean;
  actionable: boolean;
  onPress: () => void;
  trailing?: ReactNode;
};

function MemberRow({ member, isMe, actionable, onPress, trailing }: MemberRowProps) {
  const { colors } = useTheme();
  const name = personName(member.person);
  const role = g.roles[member.role];
  return (
    <View className="min-h-16 flex-row items-center gap-3 py-2">
      <Pressable
        accessibilityRole={actionable ? 'button' : 'text'}
        accessibilityLabel={`${name}, ${role}${isMe ? `, ${g.you}` : ''}`}
        disabled={!actionable}
        onPress={onPress}
        className="flex-1 flex-row items-center gap-3"
      >
        <MemberAvatar person={member.person} color={member.color} />
        <View className="flex-1 gap-0.5">
          <Text variant="bodyStrong" numberOfLines={1}>
            {name}
            {isMe ? <Text tone="muted">{`  ${g.you}`}</Text> : null}
          </Text>
          <Text variant="caption" tone="muted">
            {role}
          </Text>
        </View>
        {actionable ? <Icon name="ellipsis-horizontal" size={20} color={colors.inkMuted} /> : null}
      </Pressable>
      {trailing ? <View className="flex-row items-center gap-1">{trailing}</View> : null}
    </View>
  );
}

/** Change a member's role or remove them (owner and co-organizers, within their rights). */
function MemberSheet({
  tripId,
  myRole,
  member,
  onClose,
}: {
  tripId: string;
  myRole: TripRole | null;
  member: TripMember | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const setRole = useSetMemberRole(tripId);
  const remove = useRemoveMember(tripId);
  const [confirming, setConfirming] = useState(false);
  const name = member ? personName(member.person) : '';
  const roles = member ? assignableRoles(myRole, member.role) : [];
  const fail = (error: { code?: string; message?: string }) =>
    toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' });

  const close = () => {
    setConfirming(false);
    onClose();
  };

  return (
    <>
      <Sheet visible={member !== null && !confirming} onClose={close} title={name}>
        <View className="gap-2">
          {roles.length > 0 ? <Text variant="label">{g.changeRole}</Text> : null}
          {roles.map((role) => (
            <Button
              key={role}
              label={g.makeRole(g.roles[role])}
              variant="secondary"
              fullWidth
              loading={setRole.isPending && setRole.variables?.role === role}
              accessibilityHint={g.roleHints[role]}
              onPress={() =>
                member &&
                setRole.mutate(
                  { userId: member.person.id, role },
                  { onSuccess: close, onError: fail },
                )
              }
            />
          ))}
          {member && canRemove(myRole, member.role, false) ? (
            <Button
              label={g.remove}
              variant="ghost"
              fullWidth
              onPress={() => setConfirming(true)}
            />
          ) : null}
        </View>
      </Sheet>
      <ConfirmSheet
        visible={member !== null && confirming}
        title={g.removeTitle(name)}
        body={g.removeBody}
        confirmLabel={g.remove}
        cancelLabel={g.cancel}
        loading={remove.isPending}
        onClose={close}
        onConfirm={() =>
          member && remove.mutate(member.person.id, { onSuccess: close, onError: fail })
        }
      />
    </>
  );
}
