import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar, Button, Card, EmptyState, Skeleton, Text, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useAuth } from '../auth/AuthProvider';
import { ScreenHeader } from '../trips/components/ScreenHeader';
import { formatDate } from '../trips/dates';
import { useInvitePreview, useJoinWithInvite } from './api';
import { groupErrorReason, parseInviteToken } from './roles';

const g = strings.groups;

const openTrip = (tripId: string) =>
  router.replace({ pathname: '/trips/[tripId]', params: { tripId } });

/** Where an invite link or QR code lands: what the trip is, then Join. */
export function JoinScreen({ token: raw }: { token: string }) {
  const signedIn = useAuth().session !== null;
  const token = parseInviteToken(raw);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScreenHeader leading="close" leadingLabel={g.back} />
      {!token ? (
        <EmptyState icon="link-outline" title={g.errors.not_found} />
      ) : signedIn ? (
        <InvitePreviewCard token={token} />
      ) : (
        <EmptyState
          icon="person-circle-outline"
          title={g.signInToJoin}
          message={g.signInBody}
          actionLabel={g.signInToJoin}
          onAction={() => router.replace('/sign-in')}
        />
      )}
    </SafeAreaView>
  );
}

function InvitePreviewCard({ token }: { token: string }) {
  const toast = useToast();
  const preview = useInvitePreview(token);
  const join = useJoinWithInvite();

  if (preview.isPending) {
    return (
      <View className="gap-3 px-6 pt-4" accessible accessibilityLabel={strings.ui.loading}>
        <Skeleton height={36} width="70%" />
        <Skeleton height={140} radius={16} />
      </View>
    );
  }
  if (preview.isError) {
    return (
      <EmptyState
        icon="cloud-offline-outline"
        title={g.errors.unknown}
        actionLabel={g.retry}
        onAction={() => void preview.refetch()}
      />
    );
  }
  const data = preview.data;
  if (!data) return <EmptyState icon="link-outline" title={g.errors.not_found} />;
  if (data.state !== 'valid' && data.state !== 'joined') {
    return <EmptyState icon="time-outline" title={g.errors[data.state]} />;
  }

  const owner = data.ownerName ?? data.ownerUsername ?? strings.social.traveller;
  const dates = strings.trips.dateRange(
    formatDate(data.startDate),
    data.endDate ? formatDate(data.endDate) : null,
  );

  return (
    <View className="gap-6 px-6 pt-4">
      <Text variant="display">{g.joinTitle}</Text>
      <Card>
        <View className="gap-3">
          <View className="flex-row items-center gap-3">
            <Avatar name={owner} uri={data.ownerAvatarUrl} />
            <Text tone="muted" className="flex-1">
              {g.joinBody(owner)}
            </Text>
          </View>
          <Text variant="title">{data.title}</Text>
          <Text tone="muted">
            {dates} · {g.memberCount(data.memberCount)}
          </Text>
          {data.state === 'valid' ? (
            <Text variant="caption" tone="muted">
              {g.joinAs(g.roles[data.role])} {g.roleHints[data.role]}.
            </Text>
          ) : (
            <Text variant="caption" tone="muted">
              {g.alreadyJoined}
            </Text>
          )}
        </View>
      </Card>
      {data.state === 'valid' ? (
        <Button
          label={g.join}
          icon="people-outline"
          fullWidth
          loading={join.isPending}
          onPress={() =>
            join.mutate(token, {
              onSuccess: openTrip,
              onError: (error) =>
                toast.show({ message: g.errors[groupErrorReason(error)], type: 'error' }),
            })
          }
        />
      ) : (
        <Button label={g.openTrip} fullWidth onPress={() => openTrip(data.tripId)} />
      )}
      <Text variant="caption" tone="muted">
        {g.safetyTip}
      </Text>
    </View>
  );
}
