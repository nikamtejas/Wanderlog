import {
  eventEnd,
  eventErrorReason,
  eventPhase,
  filtersKey,
  isInsider,
  normalizeBox,
  rsvpAvailability,
  spotsLeft,
} from '../rules';

const host = { id: 'host', username: 'h', displayName: 'H', avatarUrl: null };
const event = {
  host,
  startsAt: '2026-05-01T10:00:00Z',
  endsAt: null,
  cancelledAt: null,
  removed: false,
};

describe('eventEnd and eventPhase', () => {
  it('uses the end time, or two hours after the start', () => {
    expect(eventEnd(event).toISOString()).toBe('2026-05-01T12:00:00.000Z');
    expect(eventEnd({ ...event, endsAt: '2026-05-01T18:00:00Z' }).toISOString()).toBe(
      '2026-05-01T18:00:00.000Z',
    );
  });

  it('is upcoming, live, over or cancelled', () => {
    expect(eventPhase(event, new Date('2026-05-01T09:59:00Z'))).toBe('upcoming');
    expect(eventPhase(event, new Date('2026-05-01T11:00:00Z'))).toBe('live');
    expect(eventPhase(event, new Date('2026-05-01T12:00:00Z'))).toBe('over');
    expect(eventPhase({ ...event, cancelledAt: '2026-04-01T00:00:00Z' }, new Date(0))).toBe(
      'cancelled',
    );
  });
});

describe('spotsLeft', () => {
  it('counts free spots and never goes below zero', () => {
    expect(spotsLeft({ capacity: 10, goingCount: 3 })).toBe(7);
    expect(spotsLeft({ capacity: 2, goingCount: 2 })).toBe(0);
    expect(spotsLeft({ capacity: 2, goingCount: 5 })).toBe(0);
    expect(spotsLeft({ capacity: null, goingCount: 99 })).toBeNull();
  });
});

describe('rsvpAvailability', () => {
  const before = new Date('2026-05-01T09:00:00Z');

  it('is open before the start, for anyone but the host', () => {
    expect(rsvpAvailability(event, 'guest', before)).toBe('open');
    expect(rsvpAvailability(event, 'host', before)).toBe('host');
  });

  it('closes like the database: at the end time, or at the start without one', () => {
    expect(rsvpAvailability(event, 'guest', new Date('2026-05-01T10:00:00Z'))).toBe('closed');
    expect(
      rsvpAvailability(
        { ...event, endsAt: '2026-05-03T10:00:00Z' },
        'guest',
        new Date('2026-05-02T10:00:00Z'),
      ),
    ).toBe('open');
    expect(rsvpAvailability({ ...event, cancelledAt: '2026-04-30T00:00:00Z' }, 'g', before)).toBe(
      'closed',
    );
  });

  it('stays shut for someone the host removed', () => {
    expect(rsvpAvailability({ ...event, removed: true }, 'guest', before)).toBe('removed');
  });
});

describe('isInsider', () => {
  it('is the host or a confirmed guest', () => {
    expect(isInsider({ host, myStatus: null }, 'host')).toBe(true);
    expect(isInsider({ host, myStatus: 'going' }, 'guest')).toBe(true);
    expect(isInsider({ host, myStatus: 'waitlist' }, 'guest')).toBe(false);
    expect(isInsider({ host, myStatus: 'maybe' }, 'guest')).toBe(false);
  });
});

describe('normalizeBox', () => {
  it('keeps a normal box and orders south/north', () => {
    expect(normalizeBox({ west: -9.6, south: 39, east: -8.9, north: 38.5 })).toEqual({
      west: -9.6,
      south: 38.5,
      east: -8.9,
      north: 39,
    });
  });

  it('widens boxes that wrap the world and clamps latitude', () => {
    expect(normalizeBox({ west: 170, south: -95, east: 190, north: 95 })).toEqual({
      west: -180,
      south: -90,
      east: 180,
      north: 90,
    });
  });
});

describe('filtersKey', () => {
  it('ignores tiny pans, kind order and city case', () => {
    expect(
      filtersKey({
        box: { west: -9.601, south: 38.5, east: -8.9, north: 39 },
        kinds: ['tour', 'hike'],
        city: ' Lisbon',
      }),
    ).toBe(
      filtersKey({
        box: { west: -9.6, south: 38.502, east: -8.9, north: 39 },
        kinds: ['hike', 'tour'],
        city: 'lisbon',
      }),
    );
  });

  it('tells different filters apart', () => {
    expect(filtersKey({ kinds: ['hike'] })).not.toBe(filtersKey({ kinds: ['tour'] }));
    expect(filtersKey({})).toBe(filtersKey({ kinds: [], city: '  ' }));
  });
});

describe('eventErrorReason', () => {
  it('reads the reason the database raises', () => {
    expect(eventErrorReason({ code: '42501', message: 'removed' })).toBe('removed');
    expect(eventErrorReason({ code: '22023', message: 'event_closed' })).toBe('event_closed');
    expect(eventErrorReason({ code: '23514', message: 'capacity_below_going' })).toBe(
      'capacity_below_going',
    );
  });

  it('falls back on the error code', () => {
    expect(
      eventErrorReason({ code: '42501', message: 'new row violates row-level security' }),
    ).toBe('not_allowed');
    expect(eventErrorReason({ code: 'P0002', message: 'x' })).toBe('not_found');
    expect(eventErrorReason({ message: 'Network request failed' })).toBe('unknown');
  });
});
