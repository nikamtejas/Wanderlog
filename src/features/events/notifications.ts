import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { strings } from '@/lib/strings';

import { formatTime } from '../trips/dates';
import {
  plannedReminders,
  reminderChanges,
  reminderEventId,
  type PlannedReminder,
  type ScheduledReminder,
} from './reminders';
import type { TravelEvent } from './types';

// Local event reminders (a day and an hour before), scheduled on the phone. No push server,
// no push token: the phone fires them even offline. reminders.ts decides what to schedule.

const r = strings.events.reminders;

// Show reminders while the app is open too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type ReminderEvent = Pick<
  TravelEvent,
  'id' | 'title' | 'startsAt' | 'cancelledAt' | 'myStatus' | 'host' | 'placeName' | 'city'
>;

async function granted(ask: boolean): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !ask || !current.canAskAgain) return current.granted;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function scheduledReminders(): Promise<ScheduledReminder[]> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all
    .filter((request) => reminderEventId(request.identifier))
    .map((request) => {
      const at = request.content.data?.at;
      return { id: request.identifier, at: typeof at === 'string' ? at : null };
    });
}

function content(event: ReminderEvent, reminder: PlannedReminder) {
  // The place I may see: the exact spot for confirmed guests, else the city.
  const place = event.placeName ?? event.city;
  const when =
    reminder.offset === 'day' ? r.tomorrowAt(formatTime(new Date(event.startsAt))) : r.inAnHour;
  return {
    title: event.title,
    body: place ? `${when} · ${place}` : when,
    data: { eventId: event.id, at: reminder.at },
  };
}

// One sync at a time, so two screens syncing together can't schedule a reminder twice.
let queue: Promise<void> = Promise.resolve();

/**
 * Makes the phone's reminders match these events. `ask` asks for notification permission when
 * there's something to schedule (right after I RSVP or host); background syncs never ask.
 * `alsoChecked`: event ids to clear even though they're not in `events` (e.g. deleted).
 * `complete`: `events` is all my upcoming events, so reminders for any other event go.
 */
export function syncEventReminders(
  events: ReminderEvent[],
  myId: string | undefined,
  options: { ask?: boolean; alsoChecked?: string[]; complete?: boolean } = {},
): Promise<void> {
  const run = async () => {
    const now = new Date();
    const byId = new Map(events.map((event) => [event.id, event]));
    const planned = events.flatMap((event) => plannedReminders(event, myId, now));
    const checked = new Set([...byId.keys(), ...(options.alsoChecked ?? [])]);
    const { cancel, schedule } = reminderChanges(
      checked,
      planned,
      await scheduledReminders(),
      options.complete,
    );

    await Promise.all(cancel.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
    if (schedule.length === 0 || !(await granted(options.ask ?? false))) return;
    for (const reminder of schedule) {
      const event = byId.get(reminder.eventId);
      if (!event) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: reminder.id,
        content: content(event, reminder),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(reminder.at),
        },
      });
    }
  };
  // A failed sync (e.g. permission revoked mid-way) must not break the next one.
  queue = queue.then(run).catch(() => {});
  return queue;
}

/** Cancels every event reminder, e.g. when signing out. */
export function clearEventReminders(): Promise<void> {
  return syncEventReminders([], undefined, { complete: true });
}

const opened = new Set<string>();

/** Tapping a reminder opens its event (once per notification, also after a cold start). */
export function useReminderTaps() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const { identifier, content: tapped } = response.notification.request;
    const eventId = tapped.data?.eventId;
    if (typeof eventId !== 'string' || opened.has(identifier)) return;
    opened.add(identifier);
    router.push({ pathname: '/events/[eventId]', params: { eventId } });
  }, [response]);
}
