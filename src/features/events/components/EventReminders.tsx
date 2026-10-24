import { useEffect, useMemo } from 'react';

import { useAuth } from '../../auth/AuthProvider';
import { useMyEvents } from '../api';
import { clearEventReminders, syncEventReminders, useReminderTaps } from '../notifications';

/**
 * Mounted while signed in. Keeps reminders in step with my events when the app opens: I moved
 * up from the waitlist, the host changed the time or cancelled, an event was deleted.
 * Never asks for permission; that happens when I RSVP or host.
 */
export function EventReminders() {
  const myId = useAuth().session?.user.id;
  const mine = useMyEvents();
  const events = useMemo(() => mine.data?.pages.flat() ?? [], [mine.data]);
  useReminderTaps();

  // Signing out unmounts this: reminders for this account shouldn't fire for the next one.
  useEffect(() => () => void clearEventReminders(), []);

  useEffect(() => {
    if (!mine.isSuccess) return;
    void syncEventReminders(events, myId, { complete: !mine.hasNextPage });
  }, [events, myId, mine.isSuccess, mine.hasNextPage]);

  return null;
}
