import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';

import { eventKeys } from './api';

/**
 * Refreshes an event's counts, my RSVP and the guest lists when anyone RSVPs, while mounted.
 * RLS decides which rows each subscriber hears about; a refetch then reads through
 * shared_events, so nothing private arrives this way.
 */
export function useEventChanges(eventId: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel(`event:${eventId}:attendees`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'event_attendees',
          filter: `event_id=eq.${eventId}`,
        },
        () => void queryClient.invalidateQueries({ queryKey: eventKeys.detail(eventId) }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [eventId, queryClient]);
}
