// The web app has no scheduled notifications; "Add to calendar" covers reminders there.
// Same signatures as notifications.ts.

export function syncEventReminders(..._args: unknown[]): Promise<void> {
  return Promise.resolve();
}

export function clearEventReminders(): Promise<void> {
  return Promise.resolve();
}

export function useReminderTaps() {}
