import type { Feature, FeatureCollection, Point } from 'geojson';

import type { EventFilters, EventKind, TravelEvent } from './types';

// Pure helpers for the discover screen: date presets and the map's GeoJSON.

export type DatePreset = 'any' | 'today' | 'weekend' | 'week' | 'month';
export const DATE_PRESETS: DatePreset[] = ['any', 'today', 'weekend', 'week', 'month'];

function startOfDay(date: Date): Date {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * The time window for a preset, in the phone's time zone. `from` stays unset so events that
 * have started but not ended still show (the database's default: not over yet).
 * "This weekend" is the coming Saturday and Sunday (today included when it's the weekend).
 */
export function presetWindow(
  preset: DatePreset,
  now: Date = new Date(),
): Pick<EventFilters, 'from' | 'to'> {
  const today = startOfDay(now);
  switch (preset) {
    case 'any':
      return {};
    case 'today':
      return { to: addDays(today, 1).toISOString() };
    case 'weekend': {
      const weekday = today.getDay(); // 0 = Sunday, 6 = Saturday
      const saturday = weekday === 0 ? addDays(today, -1) : addDays(today, (6 - weekday) % 7);
      const monday = addDays(saturday, 2);
      return weekday === 0 || weekday === 6
        ? { to: monday.toISOString() }
        : { from: saturday.toISOString(), to: monday.toISOString() };
    }
    case 'week':
      return { to: addDays(today, 7).toISOString() };
    case 'month':
      return { to: addDays(today, 30).toISOString() };
  }
}

/** Kinds toggle on and off; none selected means every kind. */
export function toggleKind(kinds: EventKind[], kind: EventKind): EventKind[] {
  return kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind];
}

export type EventFeatureProps = { id: string; kind: EventKind; going: boolean };

/** Map points for events (their discovery point, never more exact than I may see). */
export function eventsGeoJSON(
  events: Pick<TravelEvent, 'id' | 'kind' | 'mapLocation' | 'myStatus'>[],
): FeatureCollection<Point, EventFeatureProps> {
  return {
    type: 'FeatureCollection',
    features: events.map((event): Feature<Point, EventFeatureProps> => ({
      type: 'Feature',
      id: event.id,
      geometry: { type: 'Point', coordinates: [event.mapLocation.lng, event.mapLocation.lat] },
      properties: { id: event.id, kind: event.kind, going: event.myStatus === 'going' },
    })),
  };
}
