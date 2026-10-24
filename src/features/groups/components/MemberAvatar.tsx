import { View } from 'react-native';

import { Avatar, type AvatarSize } from '@/components/ui';

import { personName } from '../../social/people';
import type { Person } from '../../social/types';
import { memberColor } from '../colors';

/** A member's avatar with a ring in their trip color, the same color as on the shared map. */
export function MemberAvatar({
  person,
  color,
  size = 'md',
}: {
  person: Person;
  color: number;
  size?: AvatarSize;
}) {
  return (
    <View
      className="rounded-full p-0.5"
      style={{ borderWidth: 2.5, borderColor: memberColor(color) }}
    >
      <Avatar name={personName(person)} uri={person.avatarUrl} size={size} />
    </View>
  );
}
