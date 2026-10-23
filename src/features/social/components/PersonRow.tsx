import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar, Icon, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import { personName } from '../people';
import type { Person } from '../types';

type PersonRowProps = {
  person: Person;
  /** Shown under the name instead of @username. */
  subtitle?: string;
  /** Buttons on the right (follow, approve, remove…). */
  trailing?: ReactNode;
};

/** One person in a list: avatar, name, @username, a lock for private accounts. Tap opens their profile. */
export function PersonRow({ person, subtitle, trailing }: PersonRowProps) {
  const { colors } = useTheme();
  const name = personName(person);

  return (
    <View className="min-h-16 flex-row items-center gap-3 py-2">
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={name}
        accessibilityHint={strings.social.openProfileHint}
        onPress={() => router.push({ pathname: '/people/[userId]', params: { userId: person.id } })}
        className="flex-1 flex-row items-center gap-3"
      >
        <Avatar name={name} uri={person.avatarUrl} size="md" />
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-1">
            <Text variant="bodyStrong" numberOfLines={1} className="shrink">
              {name}
            </Text>
            {person.isPrivate ? (
              <View accessible accessibilityLabel={strings.social.privateBadge}>
                <Icon name="lock-closed" size={13} color={colors.inkMuted} />
              </View>
            ) : null}
          </View>
          {subtitle || person.username ? (
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {subtitle ?? `@${person.username}`}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {trailing ? <View className="flex-row items-center gap-2">{trailing}</View> : null}
    </View>
  );
}
