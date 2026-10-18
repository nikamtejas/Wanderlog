// Jest mocks for native-only libraries.
jest.mock('react-native-reanimated', () => require('./jest/reanimated'));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn, ...args) => fn(...args) }));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
// Icon fonts load through expo-asset, which has no registry in Jest.
jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text } = require('react-native');
  const Ionicons = ({ name }) => require('react').createElement(Text, null, name);
  return { __esModule: true, default: Ionicons };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
require('react-native-gesture-handler/jestSetup');
