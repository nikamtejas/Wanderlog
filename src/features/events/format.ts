import { strings } from '@/lib/strings';

import { spotsLeft } from './rules';
import type { TravelEvent } from './types';

// `timeZone` is for tests; the app shows the phone's own time zone.

function formatters(timeZone?: string) {
  return {
    day: new Intl.DateTimeFormat('en', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone,
    }),
    time: new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', timeZone }),
    dayKey: new Intl.DateTimeFormat('en-CA', { timeZone }),
  };
}

/**
 * "Sat, May 2 · 10:00 AM – 12:30 PM", or "Sat, May 2, 10:00 PM – Sun, May 3, 02:00 AM"
 * across days, or "Sat, May 2 · 10:00 AM" without an end time.
 */
export function formatEventWhen(
  event: Pick<TravelEvent, 'startsAt' | 'endsAt'>,
  timeZone?: string,
): string {
  const f = formatters(timeZone);
  const start = new Date(event.startsAt);
  const startText = `${f.day.format(start)} · ${f.time.format(start)}`;
  if (!event.endsAt) return startText;
  const end = new Date(event.endsAt);
  if (f.dayKey.format(start) === f.dayKey.format(end)) {
    return `${startText} – ${f.time.format(end)}`;
  }
  return `${f.day.format(start)}, ${f.time.format(start)} – ${f.day.format(end)}, ${f.time.format(end)}`;
}

/** "3 going · 1 maybe · 2 on the waitlist", leaving out the zeros (but always "going"). */
export function formatCounts(
  event: Pick<TravelEvent, 'goingCount' | 'maybeCount' | 'waitlistCount'>,
): string {
  const c = strings.events.counts;
  return [
    c.going(event.goingCount),
    event.maybeCount > 0 ? c.maybe(event.maybeCount) : null,
    event.waitlistCount > 0 ? c.waitlist(event.waitlistCount) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "4 spots left", "Full", or null when there's no limit. */
export function formatSpots(event: Pick<TravelEvent, 'capacity' | 'goingCount'>): string | null {
  const left = spotsLeft(event);
  return left === null ? null : strings.events.spotsLeft(left);
}

/** The link that opens an event: the hosted web app when there is one, else the app. */
export function eventUrl(eventId: string, siteUrl: string | undefined): string {
  return siteUrl
    ? `${siteUrl.replace(/\/+$/, '')}/events/${eventId}`
    : `wanderlog://events/${eventId}`;
}
