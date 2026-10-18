import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from './Text';

export type AvatarSize = 'sm' | 'md' | 'lg';

const sizes: Record<AvatarSize, { box: number; text: 'caption' | 'label' | 'heading' }> = {
  sm: { box: 32, text: 'caption' },
  md: { box: 44, text: 'label' },
  lg: { box: 72, text: 'heading' },
};

/** "Ana María López" → "AL", "jo" → "J", "" → "?" */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

export type AvatarProps = {
  name: string;
  /** Resized thumbnail URL. Falls back to initials. */
  uri?: string | null;
  size?: AvatarSize;
};

export function Avatar({ name, uri, size = 'md' }: AvatarProps) {
  const { box, text } = sizes[size];
  const dimensions = { width: box, height: box, borderRadius: box / 2 };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      className="items-center justify-center overflow-hidden bg-accent-soft"
      style={dimensions}
    >
      {uri ? (
        <Image source={uri} style={dimensions} contentFit="cover" transition={150} />
      ) : (
        <Text variant={text} tone="accent" maxFontSizeMultiplier={1}>
          {getInitials(name)}
        </Text>
      )}
    </View>
  );
}
