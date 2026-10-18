import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { tapFeedback } from './haptics';
import { motion } from './theme/tokens';

export type PressableScaleProps = Omit<PressableProps, 'style'> & {
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** How far it shrinks while pressed. */
  scaleTo?: number;
  /** Light haptic tap on press. */
  haptic?: boolean;
};

// Classes that place the element within its parent go on an outer plain View;
// everything else (colours, padding, borders, inner layout) on the Pressable.
const LAYOUT_CLASS =
  /^(self-|flex-1$|flex-auto$|grow|shrink|basis-|w-|min-w-|max-w-|m[trblxy]?-|-m)/;

export function splitLayoutClasses(className = ''): { layout: string; visual: string } {
  const layout: string[] = [];
  const visual: string[] = [];
  for (const token of className.split(/\s+/).filter(Boolean)) {
    (LAYOUT_CLASS.test(token) ? layout : visual).push(token);
  }
  return { layout: layout.join(' '), visual: visual.join(' ') };
}

/**
 * Base for every tappable element: spring press animation + subtle haptic.
 * NativeWind classes never go on the Reanimated view: on native they are not applied there.
 */
export function PressableScale({
  scaleTo = motion.pressScale,
  haptic = true,
  disabled,
  onPress,
  onPressIn,
  onPressOut,
  className,
  style,
  accessibilityRole = 'button',
  accessibilityState,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const { layout, visual } = splitLayoutClasses(className);

  return (
    <View className={layout}>
      <Animated.View style={animatedStyle}>
        <Pressable
          accessibilityRole={accessibilityRole}
          accessibilityState={
            disabled ? { ...accessibilityState, disabled: true } : accessibilityState
          }
          disabled={disabled}
          onPressIn={(event) => {
            if (!reduceMotion) scale.set(withSpring(scaleTo, motion.spring));
            onPressIn?.(event);
          }}
          onPressOut={(event) => {
            scale.set(withSpring(1, motion.spring));
            onPressOut?.(event);
          }}
          onPress={(event) => {
            if (haptic) tapFeedback();
            onPress?.(event);
          }}
          className={visual}
          style={style}
          {...rest}
        />
      </Animated.View>
    </View>
  );
}
