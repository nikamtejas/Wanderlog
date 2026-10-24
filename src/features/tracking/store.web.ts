import type { TrackingSession, TrackPoint } from './types';

// Tracking is phone-only (see isTrackingSupported). This keeps expo-sqlite, which
// needs extra wasm setup on web, out of the web bundle.

export type QueuedPoint = TrackPoint & { id: number; tripId: string };

export const addPoints = async (_tripId: string, _points: readonly TrackPoint[]) => {};
export const unsyncedPoints = async (_limit: number): Promise<QueuedPoint[]> => [];
export const countUnsynced = async () => 0;
export const markSynced = async (_ids: readonly number[]) => {};
export const deletePoints = async (_ids: readonly number[]) => {};
export const pruneSynced = async (_before: number) => {};
export const recentTripPoints = async (
  _tripId: string,
  _limit: number,
): Promise<TrackPoint[]> => [];
export const readSession = async (): Promise<TrackingSession | null> => null;
export const writeSession = async (_session: TrackingSession | null) => {};
export const readDismissedStops = async (_tripId: string) => new Set<string>();
export const dismissStop = async (_tripId: string, _key: string) => {};
