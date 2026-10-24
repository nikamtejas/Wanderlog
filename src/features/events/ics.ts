import { eventEnd } from './rules';
import type { TravelEvent } from './types';

// "Add to calendar": one event as an iCalendar file (RFC 5545) that Apple Calendar, Google
// Calendar and Outlook open. Times are written in UTC, so every calendar shows local time.

type IcsEvent = Pick<
  TravelEvent,
  | 'id'
  | 'title'
  | 'description'
  | 'startsAt'
  | 'endsAt'
  | 'location'
  | 'placeName'
  | 'meetingNote'
  | 'exactLocation'
  | 'city'
  | 'cancelledAt'
>;

/** 2026-05-01T10:00:00.000Z → 20260501T100000Z */
export function icsTime(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Text values escape backslashes, semicolons, commas and newlines. */
export function icsEscape(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const utf8Length = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/** Lines longer than 75 bytes continue on the next line after a space (never inside a character). */
export function icsFold(line: string): string {
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = utf8Length(char);
    // Continuation lines start with a space, which counts toward their 75 bytes.
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/**
 * The calendar file for an event. The exact meeting point (and GEO) only goes in when I may
 * see it; otherwise the city. `link` opens the event in Wanderlog.
 */
export function buildIcs(event: IcsEvent, link: string, now: Date = new Date()): string {
  const where = event.exactLocation ? event.placeName : event.city;
  const details = [
    event.description?.trim(),
    event.exactLocation ? event.meetingNote?.trim() : null,
    link,
  ].filter(Boolean);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wanderlog//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@wanderlog`,
    `DTSTAMP:${icsTime(now)}`,
    `DTSTART:${icsTime(new Date(event.startsAt))}`,
    `DTEND:${icsTime(eventEnd(event))}`,
    `SUMMARY:${icsEscape(event.title)}`,
    where ? `LOCATION:${icsEscape(where)}` : null,
    event.exactLocation
      ? `GEO:${event.location.lat.toFixed(6)};${event.location.lng.toFixed(6)}`
      : null,
    `DESCRIPTION:${icsEscape(details.join('\n\n'))}`,
    `URL:${link}`,
    `STATUS:${event.cancelledAt ? 'CANCELLED' : 'CONFIRMED'}`,
    // A reminder one hour before, in the calendar itself.
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsEscape(event.title)}`,
    'TRIGGER:-PT1H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines
    .filter((line): line is string => line !== null)
    .map(icsFold)
    .join('\r\n')
    .concat('\r\n');
}

/** "Sunset hike!" → "sunset-hike.ics" */
export function icsFileName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'event'}.ics`;
}
