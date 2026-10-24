import {
  plannedReminders,
  reminderChanges,
  reminderEventId,
  reminderId,
  type PlannedReminder,
} from '../reminders';

const host = { id: 'host', username: null, displayName: 'H', avatarUrl: null };
const event = {
  id: 'e1',
  startsAt: '2026-05-03T10:00:00.000Z',
  cancelledAt: null,
  myStatus: 'going' as const,
  host,
};
const now = new Date('2026-05-01T10:00:00Z');

describe('reminder ids', () => {
  it('round-trips the event id and ignores other notifications', () => {
    expect(reminderEventId(reminderId('e1', 'day'))).toBe('e1');
    expect(reminderEventId('something-else')).toBeNull();
    expect(reminderEventId('event:e1:week')).toBeNull();
  });
});

describe('plannedReminders', () => {
  it('plans a day and an hour before for confirmed guests', () => {
    expect(plannedReminders(event, 'guest', now)).toEqual([
      { id: 'event:e1:day', eventId: 'e1', offset: 'day', at: '2026-05-02T10:00:00.000Z' },
      { id: 'event:e1:hour', eventId: 'e1', offset: 'hour', at: '2026-05-03T09:00:00.000Z' },
    ]);
  });

  it('plans them for the host too', () => {
    expect(plannedReminders({ ...event, myStatus: null }, 'host', now)).toHaveLength(2);
  });

  it('plans nothing for maybe, waitlist, requests or cancelled events', () => {
    for (const myStatus of ['maybe', 'waitlist', 'requested', 'declined', null] as const) {
      expect(plannedReminders({ ...event, myStatus }, 'guest', now)).toEqual([]);
    }
    expect(plannedReminders({ ...event, cancelledAt: now.toISOString() }, 'guest', now)).toEqual(
      [],
    );
  });

  it('skips reminders that are already due', () => {
    const soon = plannedReminders(event, 'guest', new Date('2026-05-02T12:00:00Z'));
    expect(soon.map((r) => r.offset)).toEqual(['hour']);
    expect(plannedReminders(event, 'guest', new Date('2026-05-03T09:30:00Z'))).toEqual([]);
  });
});

describe('reminderChanges', () => {
  const planned = plannedReminders(event, 'guest', now);
  const scheduledAsPlanned = planned.map(({ id, at }) => ({ id, at }));
  const day = planned[0] as PlannedReminder;

  it('schedules what is missing and leaves the rest', () => {
    expect(reminderChanges(new Set(['e1']), planned, [])).toEqual({
      cancel: [],
      schedule: planned,
    });
    expect(reminderChanges(new Set(['e1']), planned, scheduledAsPlanned)).toEqual({
      cancel: [],
      schedule: [],
    });
  });

  it('replaces a reminder whose time moved', () => {
    const moved = [{ id: day.id, at: '2026-05-01T23:00:00.000Z' }];
    expect(reminderChanges(new Set(['e1']), [day], moved)).toEqual({
      cancel: [day.id],
      schedule: [day],
    });
  });

  it('cancels reminders for a checked event I no longer go to', () => {
    expect(reminderChanges(new Set(['e1']), [], scheduledAsPlanned).cancel).toEqual([
      'event:e1:day',
      'event:e1:hour',
    ]);
  });

  it('leaves other events alone unless the list is complete', () => {
    const other = [{ id: 'event:e2:day', at: '2026-05-02T00:00:00.000Z' }];
    const foreign = [{ id: 'trip-reminder', at: null }];
    expect(reminderChanges(new Set(['e1']), planned, [...other, ...foreign]).cancel).toEqual([]);
    expect(reminderChanges(new Set(['e1']), planned, [...other, ...foreign], true).cancel).toEqual([
      'event:e2:day',
    ]);
  });
});
