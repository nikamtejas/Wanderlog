import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Avatar, Button, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useFollowCounts } from '../../social/api';
import { FollowButton } from '../../social/components/FollowButton';
import { personName } from '../../social/people';
import type { Profile } from '../types';

const p = strings.profile;
const s = strings.social;

const monthYear = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });

/** Avatar, name, @username, bio, followers/following and Follow or Edit profile. */
export function ProfileHeader({ profile, isMine }: { profile: Profile; isMine: boolean }) {
  const { colors } = useTheme();
  const counts = useFollowCounts(profile.id);
  const name = personName(profile);

  const openConnections = (tab: 'followers' | 'following') =>
    router.push({ pathname: '/connections/[userId]', params: { userId: profile.id, tab } });

  return (
    // NativeWind doesn't style Reanimated views, so the layout lives on the inner View.
    <Animated.View entering={FadeInDown.duration(400)}>
      <View className="items-center gap-4 pt-2">
        {/* A soft accent ring makes the photo the centre of the page. */}
        <View className="rounded-full border-2 border-accent-soft p-1">
          <Avatar name={name} uri={profile.avatarUrl} size="lg" />
        </View>

        <View className="items-center gap-1">
          <Text variant="display" className="text-center" numberOfLines={2}>
            {name}
          </Text>
          <View className="flex-row items-center gap-1.5">
            {profile.username ? (
              <Text tone="muted" numberOfLines={1}>
                @{profile.username}
              </Text>
            ) : null}
            {profile.isPrivate ? (
              <View accessible accessibilityLabel={s.privateBadge}>
                <Icon name="lock-closed" size={14} color={colors.inkMuted} />
              </View>
            ) : null}
          </View>
        </View>

        {profile.bio ? <Text className="max-w-[340px] text-center">{profile.bio}</Text> : null}

        <View className="flex-row items-center gap-8">
          <Count
            label={s.followers}
            value={counts.data?.followers}
            onPress={() => openConnections('followers')}
          />
          <View className="h-8 w-px bg-line" />
          <Count
            label={s.following}
            value={counts.data?.following}
            onPress={() => openConnections('following')}
          />
        </View>

        <View className="flex-row gap-2">
          {isMine ? (
            <Button
              label={p.editProfile}
              icon="create-outline"
              variant="secondary"
              onPress={() => router.push('/profile/edit')}
            />
          ) : (
            <FollowButton person={profile} />
          )}
        </View>

        <Text variant="caption" tone="muted">
          {p.memberSince(monthYear.format(new Date(profile.createdAt)))}
        </Text>
      </View>
    </Animated.View>
  );
}

function Count({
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
      hitSlop={8}
      className="min-h-11 items-center justify-center"
    >
      <Text variant="heading">{value ?? '–'}</Text>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
    </Pressable>
  );
}
