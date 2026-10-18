// Minimal Reanimated mock for Jest: animations jump straight to their target value.
// Reanimated 4's own mock needs its native runtime; extend this when a component
// uses a new Reanimated API.
const { Animated: RNAnimated, View } = require('react-native');

const toTarget = (value) => value;

const layoutAnimation = () => {
  const builder = new Proxy({}, { get: () => () => builder });
  return builder;
};

function useSharedValue(initial) {
  const { useRef } = require('react');
  const ref = useRef(null);
  if (ref.current === null) {
    let current = initial;
    ref.current = {
      get: () => current,
      set: (next) => {
        current = next;
      },
      get value() {
        return current;
      },
      set value(next) {
        current = next;
      },
    };
  }
  return ref.current;
}

const createAnimatedComponent = (Component) => Component;

module.exports = {
  __esModule: true,
  default: { View, Text: RNAnimated.Text, createAnimatedComponent },
  createAnimatedComponent,
  useSharedValue,
  useAnimatedStyle: (factory) => factory(),
  useReducedMotion: () => false,
  withSpring: toTarget,
  withTiming: (value, _config, callback) => {
    callback?.(true);
    return value;
  },
  withRepeat: toTarget,
  cancelAnimation: () => undefined,
  interpolate: (_value, _input, output) => output[0],
  Easing: { ease: (t) => t, inOut: (fn) => fn },
  FadeInDown: layoutAnimation(),
  FadeOutDown: layoutAnimation(),
};
