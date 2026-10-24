import { Image } from 'expo-image';
import { memo } from 'react';
import { View } from 'react-native';

import { fonts, Text, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

import type { StepPin as StepPinData } from '../pins';

/** Photo bubble size; the pointer below it marks the exact spot. */
export const PHOTO_SIZE = 52;
export const DOT_SIZE = 28;
export const POINTER = 7;
const badgeText = { fontFamily: fonts.sansSemiBold, fontSize: 12, lineHeight: 16 };

/** How far the pin's top sits above its spot, so the pointer tip lands on the place. */
export const pinOffset = (hasPhoto: boolean) => (hasPhoto ? PHOTO_SIZE : DOT_SIZE) + POINTER;

type StepPinProps = {
  pin: StepPinData;
  /** Small signed URL for the cover photo, once loaded. */
  photoUri: string | undefined;
  selected: boolean;
  showLabel: boolean;
};

/**
 * One step on the trip map: its first photo in a ring of the day's color with a number
 * badge, or a numbered dot without a photo. The name sits underneath on a soft pill.
 */
export const StepPin = memo(function StepPin({ pin, photoUri, selected, showLabel }: StepPinProps) {
  const { colors, shadows } = useTheme();
  const hasPhoto = !!pin.cover;
  const ring = selected ? 4 : 3;
  const scale = selected ? 1.12 : 1;

  return (
    <View
      className="items-center"
      accessible
      accessibilityRole="button"
      accessibilityLabel={strings.map.pinLabel(pin.number, pin.day, pin.label)}
      accessibilityState={{ selected }}
      style={{ transform: [{ scale }] }}
    >
      {hasPhoto ? (
        <View
          style={{
            width: PHOTO_SIZE,
            height: PHOTO_SIZE,
            borderRadius: PHOTO_SIZE / 2,
            borderWidth: ring,
            borderColor: pin.color,
            backgroundColor: colors.surface,
            boxShadow: shadows.md,
          }}
        >
          <View className="flex-1 overflow-hidden rounded-full border-2 border-white bg-surface-muted">
            {photoUri ? (
              <Image
                source={{ uri: photoUri, cacheKey: `${pin.cover?.id}/sm.jpg` }}
                contentFit="cover"
                transition={150}
                recyclingKey={pin.id}
                style={{ flex: 1 }}
                accessible={false}
              />
            ) : null}
          </View>
          {/* Number badge, so the order of the route still reads at a glance. */}
          <View
            className="absolute items-center justify-center rounded-full border-2 border-white"
            style={{
              right: -6,
              top: -6,
              minWidth: 22,
              height: 22,
              paddingHorizontal: 4,
              backgroundColor: pin.color,
            }}
          >
            <Text variant="caption" tone="inverse" style={badgeText} maxFontSizeMultiplier={1}>
              {pin.number}
            </Text>
          </View>
        </View>
      ) : (
        <View
          className="items-center justify-center rounded-full border-2 border-white"
          style={{
            width: DOT_SIZE,
            height: DOT_SIZE,
            backgroundColor: pin.color,
            boxShadow: shadows.sm,
          }}
        >
          <Text variant="caption" tone="inverse" style={badgeText} maxFontSizeMultiplier={1}>
            {pin.number}
          </Text>
        </View>
      )}
      {/* The pointer: a small rotated square in the ring color. */}
      <View
        style={{
          width: POINTER * 1.6,
          height: POINTER * 1.6,
          marginTop: -POINTER,
          backgroundColor: pin.color,
          transform: [{ rotate: '45deg' }],
          zIndex: -1,
        }}
      />
      {showLabel || selected ? (
        <View
          className="mt-1 max-w-[140px] rounded-full bg-surface px-2.5 py-0.5"
          style={{ boxShadow: shadows.sm }}
        >
          <Text
            variant="caption"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={selected ? { fontFamily: fonts.sansSemiBold } : undefined}
          >
            {pin.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
});
