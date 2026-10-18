import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import type { ColorScheme } from '@/components/ui';

/**
 * MapLibre is native code that Expo Go doesn't include, and it has no web build.
 * Screens check this before loading any map module, so the rest of the app still
 * runs in Expo Go.
 */
export const isMapSupported =
  Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

// OpenFreeMap: free OpenStreetMap vector tiles, no API key or request limits.
// Attribution is required; MapLibre shows it via the (i) button.
const styles: Record<ColorScheme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

export const mapStyleUrl = (scheme: ColorScheme) => styles[scheme];
