import type { LatLng } from '../steps/geo';

/** Normal records a detailed route; saver trades detail for battery. */
export type TrackingMode = 'normal' | 'saver';

/** One GPS fix as stored on the phone until it is uploaded. */
export type TrackPoint = LatLng & {
  recordedAt: number; // epoch ms
  accuracy: number | null; // metres
  altitude: number | null; // metres
};

/** Tracking that is switched on, saved on the phone so the background task can read it. */
export type TrackingSession = {
  tripId: string;
  mode: TrackingMode;
  startedAt: number; // epoch ms
};

export type TrackingStatus = {
  session: TrackingSession | null;
  /** False when the OS stopped updates (e.g. permission revoked) while the switch is still on. */
  running: boolean;
  /** Points recorded on this phone that haven't reached the server yet. */
  pending: number;
};

/** A place where the traveller stayed long enough to be worth a step. */
export type Stop = LatLng & {
  arrivedAt: number; // epoch ms
  leftAt: number; // epoch ms
};
