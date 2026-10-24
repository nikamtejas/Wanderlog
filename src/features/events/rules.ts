import type { EventErrorReason, EventFilters, MapBox, TravelEvent } from './types';

// These mirror the database rules (events migration) so the UI only offers what will work.
// The database still decides.

export const MAX_CAPACITY = 1000;
export const MAX_EVENT_DAYS = 30;
/** For calendars and "is it over yet" when the host gave no end time. */
export const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000;

/** When the event ends: its end time, or two hours after the start. */
export function eventEnd(event: Pick<TravelEvent, 'startsAt' | 'endsAt'>): Date {
  return event.endsAt
    ? new Date(event.endsAt)
    : new Date(new Date(event.startsAt).getTime() + DEFAULT_DURATION_MS);
}

export type EventPhase = 'cancelled' | 'upcoming' | 'live' | 'over';

export function eventPhase(
  event: Pick<TravelEvent, 'startsAt' | 'endsAt' | 'cancelledAt'>,
  now: Date = new Date(),
): EventPhase {
  if (event.cancelledAt) return 'cancelled';
  if (now.getTime() < new Date(event.startsAt).getTime()) return 'upcoming';
  return now.getTime() < eventEnd(event).getTime() ? 'live' : 'over';
}

/** Free spots, or null when there's no limit. */
export function spotsLeft(event: Pick<TravelEvent, 'capacity' | 'goingCount'>): number | null {
  return event.capacity === null ? null : Math.max(0, event.capacity - event.goingCount);
}

export type RsvpAvailability = 'host' | 'removed' | 'closed' | 'open';

/**
 * Whether I can answer going / maybe. Like the database, saying yes ends once the event has
 * started (or, without an end time, at its start) or is cancelled; 'declined' always works.
 */
export function rsvpAvailability(
  event: Pick<TravelEvent, 'host' | 'startsAt' | 'endsAt' | 'cancelledAt' | 'removed'>,
  myId: string | undefined,
  now: Date = new Date(),
): RsvpAvailability {
  if (event.host.id === myId) return 'host';
  if (event.removed) return 'removed';
  const closesAt = new Date(event.endsAt ?? event.startsAt).getTime();
  if (event.cancelledAt || closesAt <= now.getTime()) return 'closed';
  return 'open';
}

/** Event chat and the guest list are for the host and confirmed attendees. */
export function isInsider(event: Pick<TravelEvent, 'host' | 'myStatus'>, myId: string | undefined) {
  return event.host.id === myId || event.myStatus === 'going';
}

/**
 * The map box as discover_events expects it. Boxes that wrap past ±180° (zoomed far out)
 * are widened to the whole world rather than split in two.
 */
export function normalizeBox(box: MapBox): MapBox {
  const clampLat = (lat: number) => Math.min(90, Math.max(-90, lat));
  const wraps = box.east - box.west >= 360 || box.west < -180 || box.east > 180;
  return {
    west: wraps ? -180 : box.west,
    east: wraps ? 180 : box.east,
    south: clampLat(Math.min(box.south, box.north)),
    north: clampLat(Math.max(box.south, box.north)),
  };
}

/** A stable query key part for filters (box rounded so tiny pans reuse the cache). */
export function filtersKey(filters: EventFilters): string {
  const round = (n: number) => Math.round(n * 100) / 100;
  const box = filters.box ? normalizeBox(filters.box) : null;
  return JSON.stringify([
    box && [round(box.west), round(box.south), round(box.east), round(box.north)],
    filters.from ?? null,
    filters.to ?? null,
    filters.kinds?.length ? [...filters.kinds].sort() : null,
    filters.city?.trim().toLowerCase() || null,
  ]);
}

const reasons: readonly EventErrorReason[] = [
  'not_found',
  'not_allowed',
  'removed',
  'event_closed',
  'capacity_below_going',
];

/** The database raises these reasons as the error message (see the events migration). */
export function eventErrorReason(error: { code?: string; message?: string }): EventErrorReason {
  const reason = reasons.find((r) => r === error.message);
  if (reason) return reason;
  if (error.code === '42501') return 'not_allowed';
  if (error.code === 'P0002') return 'not_found';
  return 'unknown';
}
