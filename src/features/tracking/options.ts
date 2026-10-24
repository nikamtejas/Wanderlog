import * as Location from 'expo-location';

import { strings } from '@/lib/strings';

import type { TrackingMode } from './types';

/** Fixes less accurate than this are noise (cell towers, indoors) and are dropped. */
export const MAX_ACCURACY_M: Record<TrackingMode, number> = { normal: 100, saver: 500 };

/**
 * Battery-friendly settings: the phone wakes the app only after moving a minimum
 * distance, and iOS/Android batch fixes ("deferred updates") instead of delivering
 * each one. Saver mode uses cell/Wi-Fi positioning and much larger steps.
 */
export function locationOptions(mode: TrackingMode): Location.LocationTaskOptions {
  const saver = mode === 'saver';
  return {
    accuracy: saver ? Location.Accuracy.Low : Location.Accuracy.Balanced,
    distanceInterval: saver ? 500 : 50,
    timeInterval: saver ? 15 * 60_000 : 60_000, // Android only
    deferredUpdatesDistance: saver ? 2000 : 250,
    deferredUpdatesInterval: saver ? 30 * 60_000 : 5 * 60_000,
    activityType: Location.ActivityType.Other,
    // iOS never resumes paused updates in the background, which would end the track.
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: false,
    foregroundService: {
      notificationTitle: strings.tracking.notificationTitle,
      notificationBody: strings.tracking.notificationBody,
    },
  };
}
