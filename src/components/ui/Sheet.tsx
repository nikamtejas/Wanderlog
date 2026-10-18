import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { strings } from '@/lib/strings';

import { Text } from './Text';
import { ThemeScope, useTheme } from './theme/ThemeProvider';
import { motion, radius, spacing } from './theme/tokens';

const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
};

/** Bottom sheet: slides up, closes on backdrop tap, back button or drag down. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const translateY = useSharedValue(screenHeight);
  // Stay mounted after `visible` turns false until the slide-out finishes.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      translateY.set(
        reduceMotion
          ? withTiming(0, { duration: motion.durationFast })
          : withSpring(0, motion.spring),
      );
    } else {
      translateY.set(
        withTiming(screenHeight, { duration: motion.durationBase }, (done) => {
          if (done) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [visible, reduceMotion, screenHeight, translateY]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY(8)
        .onUpdate((event) => {
          translateY.set(Math.max(0, event.translationY));
        })
        .onEnd((event) => {
          if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
            scheduleOnRN(onClose);
          } else {
            translateY.set(withSpring(0, motion.spring));
          }
        }),
    [onClose, translateY],
  );

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.get(), [0, screenHeight], [0.45, 0]),
  }));

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.fill}>
        <ThemeScope>
          <Animated.View style={[styles.fill, { backgroundColor: colors.scrim }, backdropStyle]}>
            <Pressable
              style={styles.fill}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={strings.ui.sheetClose}
            />
          </Animated.View>
          {/* Plain styles here: className isn't applied to Reanimated views. */}
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.sm,
                boxShadow: shadows.lg,
              },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View
                className="items-center pb-3 pt-1"
                accessible
                accessibilityLabel={strings.ui.sheetHandle}
              >
                <View className="h-1.5 w-10 rounded-full bg-line" />
              </View>
            </GestureDetector>
            {title ? (
              <Text variant="heading" className="mb-3">
                {title}
              </Text>
            ) : null}
            {children}
          </Animated.View>
        </ThemeScope>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: StyleSheet.absoluteFill,
  sheet: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.xl - 4,
    paddingTop: spacing.sm,
  },
});
