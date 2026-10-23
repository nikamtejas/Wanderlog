import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';

import { supabase } from '@/lib/supabase';

/** Tables the group_trips_planning migration streams through Supabase Realtime. */
export type LiveTable = 'messages' | 'poll_votes' | 'packing_items';

/**
 * Calls `onChange` for every insert, update and delete on `table` for one trip, while mounted.
 * RLS decides what each subscriber receives. poll_votes has no trip_id, so it's filtered by
 * the trip's polls on the caller's side (they refetch).
 */
export function useTripChanges<Row extends Record<string, unknown>>(
  tripId: string,
  table: LiveTable,
  onChange: (payload: RealtimePostgresChangesPayload<Row>) => void,
) {
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });

  useEffect(() => {
    const channel = supabase
      .channel(`trip:${tripId}:${table}`)
      .on<Row>(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          ...(table === 'poll_votes' ? {} : { filter: `trip_id=eq.${tripId}` }),
        },
        (payload) => handler.current(payload),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [tripId, table]);
}
