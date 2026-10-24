import { FlashList } from '@shopify/flash-list';
import { useState } from 'react';
import { ActivityIndicator, Share, TextInput, useWindowDimensions, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import {
  Button,
  Chip,
  Sheet,
  Skeleton,
  Text,
  typeScale,
  useTheme,
  useToast,
} from '@/components/ui';
import { strings } from '@/lib/strings';

import { shareConfig } from '../../share/api';
import { usePeopleSearch } from '../../social/api';
import { PersonRow } from '../../social/components/PersonRow';
import { personName } from '../../social/people';
import {
  useCreateInviteLink,
  useInviteLinks,
  useInviteMember,
  useRevokeInviteLink,
  useTripMembers,
} from '../api';
import { inviteLinkSummary, inviteShareUrl } from '../invites';
import { groupErrorReason, inviteLinkState, inviteUrl } from '../roles';
import type { TripRole } from '../types';

const g = strings.groups;
const QR_SIZE = 200;

type Tab = 'link' | 'username';
type LinkRole = Extract<TripRole, 'member' | 'viewer'>;

type InviteSheetProps = {
  tripId: string;
  tripTitle: string;
  /** Roles I may invite with (from invitableRoles). */
  roles: TripRole[];
  visible: boolean;
  onClose: () => void;
};

/** "Join my trip": an invite link with its QR code, or invite someone by username. */
export function InviteSheet({ tripId, tripTitle, roles, visible, onClose }: InviteSheetProps) {
  const [tab, setTab] = useState<Tab>('link');
  return (
    <Sheet visible={visible} onClose={onClose} title={g.inviteTitle}>
      <View className="flex-row gap-2 pb-4">
        <Chip
          label={g.linkTab}
          icon="qr-code-outline"
          selected={tab === 'link'}
          onPress={() => setTab('link')}
        />
        <Chip
          label={g.usernameTab}
          icon="at"
          selected={tab === 'username'}
          onPress={() => setTab('username')}
        />
      </View>
      {visible ? (
        tab === 'link' ? (
          <LinkTab tripId={tripId} tripTitle={tripTitle} />
        ) : (
          <UsernameTab tripId={tripId} roles={roles} />
        )
      ) : null}
      <Text variant="caption" tone="muted" className="pt-4">
        {g.safetyTip}
      </Text>
    </Sheet>
  );
}

function LinkTab({ tripId, tripTitle }: { tripId: string; tripTitle: string }) {
  const { colors } = useTheme();
  const toast = useToast();
  const links = useInviteLinks(tripId);
  const create = useCreateInviteLink(tripId);
  const revoke = useRevokeInviteLink(tripId);
  const [role, setRole] = useState<LinkRole>('member');
  const link = links.data?.find((l) => inviteLinkState(l) === 'active');

  const fail = (error: { code?: string; message?: string }) =>
    toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' });

  if (links.isPending) {
    return (
      <View className="items-center gap-3" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={QR_SIZE} width={QR_SIZE} radius={16} />
        <Skeleton height={52} radius={26} />
      </View>
    );
  }

  if (!link) {
    return (
      <View className="gap-4">
        <Text variant="label">{g.inviteAs}</Text>
        <View className="flex-row gap-2">
          {(['member', 'viewer'] as const).map((r) => (
            <Chip key={r} label={g.roles[r]} selected={role === r} onPress={() => setRole(r)} />
          ))}
        </View>
        <Text variant="caption" tone="muted">
          {g.roleHints[role]}
        </Text>
        <Button
          label={g.createLink}
          icon="link-outline"
          fullWidth
          loading={create.isPending}
          onPress={() => create.mutate({ role }, { onError: fail })}
        />
      </View>
    );
  }

  const shareUrl = inviteShareUrl(link.token, shareConfig.siteUrl);

  return (
    <View className="items-center gap-4">
      <View
        className="rounded-xl bg-white p-4"
        accessible
        accessibilityRole="image"
        accessibilityLabel={g.qrLabel}
      >
        {/* Black on white in both themes: cameras read it best. */}
        <QRCode
          value={inviteUrl(link.token)}
          size={QR_SIZE}
          color="#000000"
          backgroundColor="#FFFFFF"
        />
      </View>
      <Text variant="caption" tone="muted" className="text-center">
        {g.qrHint}
      </Text>
      <Text variant="label" className="text-center">
        {g.roles[link.role]} · {inviteLinkSummary(link)}
      </Text>
      <View className="w-full gap-2">
        <Button
          label={g.shareLink}
          icon="share-outline"
          fullWidth
          onPress={() =>
            void Share.share({ message: g.inviteMessage(tripTitle, shareUrl) }).catch(
              () => undefined,
            )
          }
        />
        <Button
          label={g.revokeLink}
          variant="ghost"
          fullWidth
          loading={revoke.isPending}
          onPress={() =>
            revoke.mutate(link.id, {
              onSuccess: () => toast.show({ message: g.linkRevoked, type: 'success' }),
              onError: fail,
            })
          }
        />
      </View>
      {links.isFetching ? <ActivityIndicator color={colors.accent} /> : null}
    </View>
  );
}

function UsernameTab({ tripId, roles }: { tripId: string; roles: TripRole[] }) {
  const { colors } = useTheme();
  const toast = useToast();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<TripRole>(
    roles.includes('member') ? 'member' : (roles[0] ?? 'member'),
  );
  const [invitedIds, setInvitedIds] = useState<ReadonlySet<string>>(new Set());
  const search = usePeopleSearch(query);
  const members = useTripMembers(tripId);
  const invite = useInviteMember(tripId);
  const memberIds = new Set(members.data?.map((m) => m.person.id));
  const people = (search.data?.pages.flat() ?? []).filter((p) => !memberIds.has(p.id));

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {roles.map((r) => (
          <Chip key={r} label={g.roles[r]} selected={role === r} onPress={() => setRole(r)} />
        ))}
      </View>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={g.searchPlaceholder}
        placeholderTextColor={colors.inkMuted}
        accessibilityLabel={g.searchPlaceholder}
        autoCapitalize="none"
        autoCorrect={false}
        className="min-h-12 rounded-md border border-line bg-canvas px-4 text-ink"
        style={typeScale.body}
      />
      <View style={{ height: Math.min(height * 0.4, 360) }}>
        {query.trim().length < 2 ? (
          <Text variant="caption" tone="muted">
            {g.searchHint}
          </Text>
        ) : search.isPending ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <FlashList
            data={people}
            keyExtractor={(person) => person.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const done = invitedIds.has(item.id);
              return (
                <PersonRow
                  person={item}
                  trailing={
                    <Button
                      label={done ? g.invited : g.inviteButton}
                      variant={done ? 'secondary' : 'primary'}
                      disabled={done}
                      onPress={() =>
                        invite.mutate(
                          { userId: item.id, role },
                          {
                            onSuccess: (status) => {
                              setInvitedIds((ids) => new Set(ids).add(item.id));
                              const name = personName(item);
                              toast.show({
                                message:
                                  status === 'joined' ? g.joinedToast(name) : g.invitedToast(name),
                                type: 'success',
                              });
                            },
                            onError: (error) =>
                              toast.show({
                                message: g.errors[groupErrorReason(error)],
                                type: 'error',
                              }),
                          },
                        )
                      }
                    />
                  }
                />
              );
            }}
            onEndReached={() => {
              if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage();
            }}
            ListEmptyComponent={
              <Text variant="caption" tone="muted">
                {g.noResults}
              </Text>
            }
          />
        )}
      </View>
    </View>
  );
}
