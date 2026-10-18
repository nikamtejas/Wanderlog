import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useTheme } from './theme/ThemeProvider';

export type PhotoCardProps = {
  /** Use a resized/CDN URL, never the full original, in lists. */
  source: ImageSource | string;
  title: string;
  subtitle?: string;
  /** Blurhash shown while loading. */
  placeholder?: string;
  aspectRatio?: number;
  onPress?: () => void;
  testID?: string;
};

/** Photo-first card: the image is the hero, text sits on a soft scrim. */
export function PhotoCard({
  source,
  title,
  subtitle,
  placeholder,
  aspectRatio = 4 / 5,
  onPress,
  testID,
}: PhotoCardProps) {
  const { colors, shadows } = useTheme();
  const label = subtitle ? `${title}, ${subtitle}` : title;
  const classes = 'overflow-hidden rounded-xl bg-surface-muted';
  const style = { aspectRatio, boxShadow: shadows.md };

  const content = (
    <>
      <Image
        source={source}
        placeholder={placeholder ? { blurhash: placeholder } : undefined}
        contentFit="cover"
        transition={250}
        style={StyleSheet.absoluteFill}
        accessible={false}
      />
      {/* 73 = ~45% alpha on the scrim color */}
      <View
        className="absolute bottom-0 left-0 right-0 gap-0.5 px-4 pb-4 pt-6"
        style={{ backgroundColor: `${colors.scrim}73` }}
      >
        <Text variant="heading" tone="inverse" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="inverse" numberOfLines={1} className="opacity-90">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );

  if (onPress) {
    return (
      <PressableScale
        testID={testID}
        onPress={onPress}
        accessibilityLabel={label}
        className={classes}
        style={style}
      >
        {content}
      </PressableScale>
    );
  }

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      className={classes}
      style={style}
    >
      {content}
    </View>
  );
}
