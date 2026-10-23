import { router } from 'expo-router';
import { Pressable, Switch, View } from 'react-native';

import { Card, Icon, Text, useTheme, useToast } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useFollowCounts, useMyProfile, useSetPrivateAccount } from '../api';

const s = strings.social;

/**
 * Followers, following, open requests and the private-account switch, for my Profile tab.
 * `showCounts={false}` when the profile header already shows the counts.
 */
export function SocialCard({
  userId,
  showCounts = true,
}: {
  userId: string;
  showCounts?: boolean;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const counts = useFollowCounts(userId);
  const me = useMyProfile();
  const setPrivate = useSetPrivateAccount();

  const open = (tab: 'followers' | 'following') =>
    router.push({ pathname: '/connections/[userId]', params: { userId, tab } });

  return (
    <Card>
      <View className="gap-4">
        {showCounts ? (
          <View className="flex-row gap-6">
            <CountLink
              label={s.followers}
              value={counts.data?.followers}
              onPress={() => open('followers')}
            />
            <CountLink
              label={s.following}
              value={counts.data?.following}
              onPress={() => open('following')}
            />
          </View>
        ) : null}

        {counts.data?.requests ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/connections/requests')}
            className="min-h-11 flex-row items-center justify-between"
          >
            <Text variant="bodyStrong">{s.requestsRow(counts.data.requests)}</Text>
            <Icon name="chevron-forward" size={18} color={colors.inkMuted} />
          </Pressable>
        ) : null}

        <View className="flex-row items-center gap-4">
          <View className="flex-1 gap-0.5">
            <Text variant="bodyStrong">{s.privateAccount}</Text>
            <Text variant="caption" tone="muted">
              {s.privateAccountBody}
            </Text>
          </View>
          <Switch
            accessibilityLabel={s.privateAccount}
            value={me.data?.isPrivate ?? false}
            disabled={!me.data}
            trackColor={{ true: colors.accent, false: colors.line }}
            onValueChange={(value) =>
              setPrivate.mutate(value, {
                onError: () => toast.show({ message: s.actionFailed, type: 'error' }),
              })
            }
          />
        </View>
      </View>
    </Card>
  );
}

function CountLink({
  label,
  value,
  onPress,
}: {
  label: string;
  value: number | undefined;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value === undefined ? label : `${value} ${label}`}
      onPress={onPress}
      className="min-h-11 justify-center"
    >
      <Text variant="heading">{value ?? '–'}</Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </Pressable>
  );
}
