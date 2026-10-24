import { buildIcs, icsEscape, icsFileName, icsFold, icsTime } from '../ics';

const event = {
  id: 'e1',
  title: 'Coffee, cake; chat',
  description: 'Bring a book\nor two',
  startsAt: '2026-05-02T10:00:00Z',
  endsAt: null,
  location: { lat: 38.71, lng: -9.14 },
  placeName: 'Café Central, Rua Augusta 5',
  meetingNote: 'Blue door',
  exactLocation: true,
  city: 'Lisbon',
  cancelledAt: null,
};
const link = 'wanderlog://events/e1';
const now = new Date('2026-05-01T08:30:15.123Z');

const unfold = (ics: string) => ics.replace(/\r\n /g, '');
const lines = (ics: string) => unfold(ics).trimEnd().split('\r\n');

describe('icsTime, icsEscape', () => {
  it('writes UTC times without separators', () => {
    expect(icsTime(now)).toBe('20260501T083015Z');
  });

  it('escapes backslashes, commas, semicolons and newlines', () => {
    expect(icsEscape('a\\b, c; d\ne')).toBe('a\\\\b\\, c\\; d\\ne');
  });
});

describe('icsFold', () => {
  it('leaves short lines alone', () => {
    expect(icsFold('SUMMARY:Hike')).toBe('SUMMARY:Hike');
  });

  it('folds at 75 bytes without splitting a character', () => {
    const folded = icsFold(`DESCRIPTION:${'é'.repeat(80)}`);
    const parts = folded.split('\r\n');
    const bytes = (text: string) => new TextEncoder().encode(text).length;
    expect(parts.length).toBeGreaterThan(1);
    parts.forEach((part) => expect(bytes(part)).toBeLessThanOrEqual(75));
    parts.slice(1).forEach((part) => expect(part.startsWith(' ')).toBe(true));
    expect(unfold(folded)).toBe(`DESCRIPTION:${'é'.repeat(80)}`);
  });
});

describe('buildIcs', () => {
  it('builds one event with CRLF lines, a two-hour default and a reminder', () => {
    const ics = buildIcs(event, link, now);
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(lines(ics)).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Wanderlog//Events//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:e1@wanderlog',
      'DTSTAMP:20260501T083015Z',
      'DTSTART:20260502T100000Z',
      'DTEND:20260502T120000Z',
      'SUMMARY:Coffee\\, cake\\; chat',
      'LOCATION:Café Central\\, Rua Augusta 5',
      'GEO:38.710000;-9.140000',
      'DESCRIPTION:Bring a book\\nor two\\n\\nBlue door\\n\\nwanderlog://events/e1',
      'URL:wanderlog://events/e1',
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Coffee\\, cake\\; chat',
      'TRIGGER:-PT1H',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ]);
  });

  it('keeps a hidden meeting point out: city only, no GEO, no directions', () => {
    const ics = lines(buildIcs({ ...event, exactLocation: false }, link, now));
    expect(ics).toContain('LOCATION:Lisbon');
    expect(ics.some((line) => line.startsWith('GEO:'))).toBe(false);
    expect(ics.join('\n')).not.toContain('Blue door');
    expect(ics.join('\n')).not.toContain('Rua Augusta');
  });

  it('uses the end time and marks cancelled events', () => {
    const ics = lines(
      buildIcs(
        { ...event, endsAt: '2026-05-03T18:30:00Z', cancelledAt: '2026-05-01T00:00:00Z' },
        link,
        now,
      ),
    );
    expect(ics).toContain('DTEND:20260503T183000Z');
    expect(ics).toContain('STATUS:CANCELLED');
  });
});

describe('icsFileName', () => {
  it('makes a safe file name', () => {
    expect(icsFileName('Sunset hike!')).toBe('sunset-hike.ics');
    expect(icsFileName('Café crème à Lisbonne')).toBe('cafe-creme-a-lisbonne.ics');
    expect(icsFileName('🎉🎉')).toBe('event.ics');
  });
});
