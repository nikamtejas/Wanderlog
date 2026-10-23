import { useCallback, useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon, Text, motion, tapFeedback, useTheme } from '@/components/ui';
import { strings } from '@/lib/strings';

const f = strings.feed;

type LikeButtonProps = {
  liked: boolean;
  count: number;
  onToggle: () => void;
};

/** Heart with a little pop and a ring burst when it turns on. */
export function LikeButton({ liked, count, onToggle }: LikeButtonProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const ring = useSharedValue(0);
  const wasLiked = useRef(liked);

  // Animate on every change to liked, also when a double tap on the photo did it.
  useEffect(() => {
    if (liked && !wasLiked.current && !reduceMotion) {
      scale.set(withSequence(withSpring(1.35, motion.spring), withSpring(1, motion.spring)));
      ring.set(0);
      ring.set(withTiming(1, { duration: 420 }));
    }
    wasLiked.current = liked;
  }, [liked, reduceMotion, ring, scale]);

  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.get() === 0 ? 0 : 1 - ring.get(),
    transform: [{ scale: 0.6 + ring.get() * 0.9 }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={liked ? f.unlike : f.like}
      accessibilityState={{ selected: liked }}
      accessibilityValue={{ text: f.likes(count) }}
      hitSlop={8}
      onPress={() => {
        tapFeedback();
        onToggle();
      }}
      className="min-h-11 flex-row items-center gap-1.5 pr-2"
    >
      <View className="h-7 w-7 items-center justify-center">
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              width: 28,
              height: 28,
              borderRadius: 14,
              borderWidth: 2,
              borderColor: colors.danger,
            },
            ringStyle,
          ]}
        />
        <Animated.View style={heartStyle}>
          <Icon
            name={liked ? 'heart' : 'heart-outline'}
            size={24}
            color={liked ? colors.danger : colors.ink}
          />
        </Animated.View>
      </View>
      {count > 0 ? (
        <Text variant="label" tone="muted">
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** The big heart that floats up over a photo after a double tap. */
export function useHeartBurst() {
  const progress = useSharedValue(0);
  const reduceMotion = useReducedMotion();

  const style = useAnimatedStyle(() => ({
    opacity: progress.get() === 0 ? 0 : Math.min(1, (1 - progress.get()) * 2.5),
    transform: [
      { scale: 0.5 + Math.min(progress.get(), 0.3) * 2 },
      { translateY: -progress.get() * 24 },
    ],
  }));

  const play = useCallback(() => {
    if (reduceMotion) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: 700 }));
  }, [progress, reduceMotion]);

  return { style, play };
}
