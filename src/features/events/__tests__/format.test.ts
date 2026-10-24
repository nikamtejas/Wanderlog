import { eventUrl, formatCounts, formatEventWhen, formatSpots } from '../format';
import { parseCapacity, validateEvent } from '../validation';

const place = {
  id: 'p',
  name: 'Park',
  address: 'Park, Lisbon',
  lat: 38.7,
  lng: -9.1,
  countryCode: 'PT',
};
const now = new Date('2026-05-01T12:00:00Z');

describe('formatEventWhen', () => {
  it('shows one day with a time range', () => {
    expect(
      formatEventWhen({ startsAt: '2026-05-02T10:00:00Z', endsAt: '2026-05-02T12:30:00Z' }, 'UTC'),
    ).toBe('Sat, May 2 · 10:00 AM – 12:30 PM');
  });

  it('shows both days when it runs past midnight, and only the start without an end', () => {
    expect(
      formatEventWhen({ startsAt: '2026-05-02T22:00:00Z', endsAt: '2026-05-03T02:00:00Z' }, 'UTC'),
    ).toBe('Sat, May 2, 10:00 PM – Sun, May 3, 02:00 AM');
    expect(formatEventWhen({ startsAt: '2026-05-02T10:00:00Z', endsAt: null }, 'UTC')).toBe(
      'Sat, May 2 · 10:00 AM',
    );
  });
});

describe('formatCounts and formatSpots', () => {
  it('leaves out zeros except going', () => {
    expect(formatCounts({ goingCount: 0, maybeCount: 0, waitlistCount: 0 })).toBe('0 going');
    expect(formatCounts({ goingCount: 3, maybeCount: 1, waitlistCount: 2 })).toBe(
      '3 going · 1 maybe · 2 on the waitlist',
    );
  });

  it('says how many spots are left', () => {
    expect(formatSpots({ capacity: 10, goingCount: 6 })).toBe('4 spots left');
    expect(formatSpots({ capacity: 2, goingCount: 1 })).toBe('1 spot left');
    expect(formatSpots({ capacity: 2, goingCount: 2 })).toBe('Full');
    expect(formatSpots({ capacity: null, goingCount: 2 })).toBeNull();
  });
});

describe('eventUrl', () => {
  it('uses the hosted web app when there is one', () => {
    expect(eventUrl('e1', 'https://wanderlog.expo.app/')).toBe(
      'https://wanderlog.expo.app/events/e1',
    );
    expect(eventUrl('e1', '')).toBe('wanderlog://events/e1');
  });
});

describe('parseCapacity', () => {
  it('reads empty as no limit and rejects anything but 1–1000', () => {
    expect(parseCapacity('  ')).toBeNull();
    expect(parseCapacity(' 12 ')).toBe(12);
    expect(parseCapacity('1000')).toBe(1000);
    expect(parseCapacity('0')).toBeNaN();
    expect(parseCapacity('1001')).toBeNaN();
    expect(parseCapacity('2.5')).toBeNaN();
    expect(parseCapacity('-3')).toBeNaN();
  });
});

describe('validateEvent', () => {
  const valid = {
    title: 'Coffee',
    place,
    startsAt: new Date('2026-05-02T10:00:00Z'),
    endsAt: null,
    capacity: '',
  };

  it('accepts a complete event', () => {
    expect(validateEvent(valid, now)).toEqual({});
  });

  it('needs a title, a place and a future start', () => {
    expect(
      Object.keys(
        validateEvent(
          { ...valid, title: '  ', place: null, startsAt: new Date('2026-05-01T11:00:00Z') },
          now,
        ),
      ).sort(),
    ).toEqual(['place', 'startsAt', 'title']);
  });

  it('lets an edit keep a start that has passed', () => {
    const started = new Date('2026-05-01T11:00:00Z');
    expect(validateEvent({ ...valid, startsAt: started }, now, started)).toEqual({});
  });

  it('checks the end time and the capacity like the database', () => {
    expect(validateEvent({ ...valid, endsAt: valid.startsAt }, now).endsAt).toBeDefined();
    expect(
      validateEvent({ ...valid, endsAt: new Date('2026-06-02T10:00:01Z') }, now).endsAt,
    ).toBeDefined();
    expect(
      validateEvent({ ...valid, endsAt: new Date('2026-06-01T10:00:00Z') }, now).endsAt,
    ).toBeUndefined();
    expect(validateEvent({ ...valid, capacity: 'ten' }, now).capacity).toBeDefined();
  });
});
