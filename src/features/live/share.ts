import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { strings } from '@/lib/strings';
import { supabase } from '@/lib/supabase';

import { deleteValue, readValue, writeValue } from '../offline/db';
import { isTrackingSupported, TrackingPermissionError } from '../tracking/tracking';
import { shouldSend } from './members';
import type { LiveDuration, LiveShare } from './types';

export const LIVE_TASK = 'wanderlog-live-location';
const SHARE_KEY = 'live-share';

/** Live sharing uses the same background location as tracking (phones only). */
export const isLiveSupported = isTrackingSupported;

export async function readShare(): Promise<LiveShare | null> {
  const value = await readValue(SHARE_KEY);
  return value ? (JSON.parse(value) as LiveShare) : null;
}

const isActive = (share: LiveShare | null): share is LiveShare =>
  !!share && Date.parse(share.expiresAt) > Date.now();

let lastSentAt: number | null = null;

async function endLocally() {
  if (await Location.hasStartedLocationUpdatesAsync(LIVE_TASK)) {
    await Location.stopLocationUpdatesAsync(LIVE_TASK);
  }
  await deleteValue(SHARE_KEY);
  lastSentAt = null;
}

// The OS starts the app headless to deliver locations, so the task must be defined at
// import time (the root layout imports this file).
if (isLiveSupported) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LIVE_TASK, async ({ data }) => {
    const share = await readShare();
    // Expired: stop using GPS even if the server never answers again.
    if (!isActive(share)) return endLocally();
    const latest = data?.locations.at(-1);
    if (!latest || !shouldSend(lastSentAt, Date.now())) return;

    lastSentAt = Date.now();
    const { data: stillSharing, error } = await supabase.rpc('update_live_location', {
      p_trip_id: share.tripId,
      p_lat: latest.coords.latitude,
      p_lng: latest.coords.longitude,
      p_accuracy_m: latest.coords.accuracy ?? undefined,
      p_recorded_at: new Date(latest.timestamp).toISOString(),
    });
    // Offline: try again with the next fix. Ended (stopped elsewhere, left the trip): stop.
    if (!error && stillSharing === false) await endLocally();
  });
}

/** Asks for background location, starts the share on the server, then starts sending. */
export async function startSharing(tripId: string, duration: LiveDuration): Promise<LiveShare> {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) throw new TrackingPermissionError('foreground');
  const background = await Location.requestBackgroundPermissionsAsync();
  if (!background.granted) throw new TrackingPermissionError('background');

  const { data: expiresAt, error } = await supabase.rpc('start_live_location', {
    p_trip_id: tripId,
    p_duration: duration,
  });
  if (error) throw error;

  // One share at a time: starting on another trip replaces the old one.
  const previous = await readShare();
  if (previous && previous.tripId !== tripId) {
    await supabase.rpc('stop_live_location', { p_trip_id: previous.tripId });
  }
  const share: LiveShare = { tripId, expiresAt };
  await writeValue(SHARE_KEY, JSON.stringify(share));
  lastSentAt = null;
  if (await Location.hasStartedLocationUpdatesAsync(LIVE_TASK)) {
    await Location.stopLocationUpdatesAsync(LIVE_TASK);
  }
  await Location.startLocationUpdatesAsync(LIVE_TASK, {
    accuracy: Location.Accuracy.High,
    distanceInterval: 25,
    timeInterval: 30_000, // Android only
    activityType: Location.ActivityType.Other,
    pausesUpdatesAutomatically: false,
    // iOS shows the blue location pill while sharing, so it's always clear.
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: strings.live.notificationTitle,
      notificationBody: strings.live.notificationBody,
    },
  });
  return share;
}

/** One tap: stops GPS on the phone first, then removes the position from the server. */
export async function stopSharing() {
  const share = await readShare();
  await endLocally();
  if (share) {
    const { error } = await supabase.rpc('stop_live_location', { p_trip_id: share.tripId });
    if (error) throw error;
  }
}

/** My share if it's still running (cleans up one that expired while the app was closed). */
export async function getMyShare(): Promise<LiveShare | null> {
  const share = await readShare();
  if (!isActive(share)) {
    if (share) await endLocally();
    return null;
  }
  return share;
}
