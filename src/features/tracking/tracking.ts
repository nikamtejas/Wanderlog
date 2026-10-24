import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { locationOptions, MAX_ACCURACY_M } from './options';
import { addPoints, countUnsynced, readSession, writeSession } from './store';
import { syncPoints } from './sync';
import type { TrackingMode, TrackingStatus, TrackPoint } from './types';

export const TRACKING_TASK = 'wanderlog-trip-tracking';

/** Background location needs a dev or store build on iOS/Android. */
export const isTrackingSupported = Platform.OS === 'ios' || Platform.OS === 'android';

export class TrackingPermissionError extends Error {
  constructor(readonly reason: 'foreground' | 'background') {
    super(`Location permission missing: ${reason}`);
    this.name = 'TrackingPermissionError';
  }
}

function toTrackPoint({ coords, timestamp }: Location.LocationObject): TrackPoint {
  return {
    lat: coords.latitude,
    lng: coords.longitude,
    recordedAt: Math.round(timestamp),
    accuracy: coords.accuracy,
    altitude: coords.altitude,
  };
}

// The OS starts the app headless to deliver locations, so the task must be defined
// at import time (this file is imported from the root layout).
if (isTrackingSupported) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
    TRACKING_TASK,
    async ({ data, error }) => {
      if (error || !data) return;
      const session = await readSession();
      if (!session) return;
      const points = data.locations
        .filter((l) => (l.coords.accuracy ?? Infinity) <= MAX_ACCURACY_M[session.mode])
        .map(toTrackPoint);
      if (points.length > 0) await addPoints(session.tripId, points);
      // Best effort; offline points stay queued for the next run.
      await syncPoints().catch(() => undefined);
    },
  );
}

/** Asks for "while using" then "always" location, then records this trip's route. */
export async function startTracking(tripId: string, mode: TrackingMode) {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) throw new TrackingPermissionError('foreground');
  const background = await Location.requestBackgroundPermissionsAsync();
  if (!background.granted) throw new TrackingPermissionError('background');

  if (await Location.hasStartedLocationUpdatesAsync(TRACKING_TASK)) {
    await Location.stopLocationUpdatesAsync(TRACKING_TASK);
  }
  const previous = await readSession();
  await writeSession({
    tripId,
    mode,
    // Switching mode on the same trip keeps the original start.
    startedAt: previous?.tripId === tripId ? previous.startedAt : Date.now(),
  });
  await Location.startLocationUpdatesAsync(TRACKING_TASK, locationOptions(mode));
}

export async function stopTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(TRACKING_TASK)) {
    await Location.stopLocationUpdatesAsync(TRACKING_TASK);
  }
  await writeSession(null);
  await syncPoints().catch(() => undefined);
}

export async function getTrackingStatus(): Promise<TrackingStatus> {
  const [session, running, pending] = await Promise.all([
    readSession(),
    Location.hasStartedLocationUpdatesAsync(TRACKING_TASK),
    countUnsynced(),
  ]);
  return { session, running: !!session && running, pending };
}
