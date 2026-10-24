import type { LatLng } from '../steps/geo';

/** How long to share, as the start_live_location database function names it. */
export type LiveDuration = 'hour' | 'eight_hours' | 'trip_end';
export const liveDurations: readonly LiveDuration[] = ['hour', 'eight_hours', 'trip_end'];

/** My active share, saved on the phone so the background task knows where to send. */
export type LiveShare = { tripId: string; expiresAt: string };

/** A live_locations row as the app reads it (RLS already dropped what I may not see). */
export type LiveLocation = LatLng & {
  userId: string;
  accuracy: number | null;
  recordedAt: string;
  expiresAt: string;
};

/** A member to draw on the trip map. */
export type LiveMember = LiveLocation & {
  name: string;
  initials: string;
  color: string;
  isMe: boolean;
};
