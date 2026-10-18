import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Haptics are a nicety: never let a missing motor or web platform throw.
const isSupported = Platform.OS === 'ios' || Platform.OS === 'android';

export function tapFeedback() {
  if (isSupported) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function selectionFeedback() {
  if (isSupported) Haptics.selectionAsync().catch(() => undefined);
}

export function notifyFeedback(type: 'success' | 'error') {
  if (!isSupported) return;
  const kind =
    type === 'success'
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Error;
  Haptics.notificationAsync(kind).catch(() => undefined);
}
