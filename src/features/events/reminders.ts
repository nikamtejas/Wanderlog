import type { TravelEvent } from './types';

// Which reminders the phone should have scheduled for an event. Pure, so it's unit-tested;
// notifications.ts does the scheduling. Reminders are local: nothing goes through a server.

export type ReminderOffset = 'day' | 'hour';

const OFFSETS: { offset: ReminderOffset; ms: number }[] = [
  { offset: 'day', ms: 24 * 60 * 60 * 1000 },
  { offset: 'hour', ms: 60 * 60 * 1000 },
];
/** A reminder due in less than this is skipped (it would fire right away). */
const MIN_LEAD_MS = 60 * 1000;

export type PlannedReminder = {
  id: string;
  eventId: string;
  offset: ReminderOffset;
  /** When it fires, as an ISO string. */
  at: string;
};

const PREFIX = 'event:';

export function reminderId(eventId: string, offset: ReminderOffset): string {
  return `${PREFIX}${eventId}:${offset}`;
}

/** The event id inside one of our reminder ids; null for any other notification. */
export function reminderEventId(id: string): string | null {
  const match = /^event:([^:]+):(day|hour)$/.exec(id);
  return match?.[1] ?? null;
}

/**
 * A day and an hour before the start, for the host and for confirmed guests, while the event
 * is on. Waitlisted people get theirs once they move up (the next sync sees 'going').
 */
export function plannedReminders(
  event: Pick<TravelEvent, 'id' | 'startsAt' | 'cancelledAt' | 'myStatus' | 'host'>,
  myId: string | undefined,
  now: Date = new Date(),
): PlannedReminder[] {
  const wanted = !event.cancelledAt && (event.host.id === myId || event.myStatus === 'going');
  if (!wanted) return [];
  const start = new Date(event.startsAt).getTime();
  return OFFSETS.filter(({ ms }) => start - ms > now.getTime() + MIN_LEAD_MS).map(
    ({ offset, ms }) => ({
      id: reminderId(event.id, offset),
      eventId: event.id,
      offset,
      at: new Date(start - ms).toISOString(),
    }),
  );
}

export type ScheduledReminder = { id: string; at: string | null };

/**
 * What to change so the phone matches the plan for the events in `checked`.
 * `scheduled` is everything of ours on the phone. A reminder whose time changed (the host moved
 * the event) is replaced. With `complete` (`checked` is all my upcoming events), reminders for
 * any other event are cancelled too: deleted events, or ones I'm no longer part of.
 */
export function reminderChanges(
  checked: ReadonlySet<string>,
  planned: PlannedReminder[],
  scheduled: ScheduledReminder[],
  complete = false,
): { cancel: string[]; schedule: PlannedReminder[] } {
  const plannedById = new Map(planned.map((reminder) => [reminder.id, reminder]));
  const scheduledById = new Map(scheduled.map((reminder) => [reminder.id, reminder]));

  const cancel = scheduled
    .filter(({ id, at }) => {
      const eventId = reminderEventId(id);
      if (!eventId) return false;
      if (!checked.has(eventId)) return complete;
      return plannedById.get(id)?.at !== at;
    })
    .map(({ id }) => id);
  const schedule = planned.filter((reminder) => scheduledById.get(reminder.id)?.at !== reminder.at);
  return { cancel, schedule };
}
