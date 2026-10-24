import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database';

import { useAuth } from '../auth/AuthProvider';
import { toPerson, type ProfileRow } from '../social/people';
import type { ReportReason } from '../feed/types';
import { parseEwkbPoint, toEwkt } from '../steps/geo';
import { filtersKey, normalizeBox } from './rules';
import type {
  Attendee,
  AttendeeStatus,
  EventDraft,
  EventFilters,
  EventVisibility,
  RsvpChoice,
  TravelEvent,
} from './types';

// Events (events migration). Everyone reads shared_events, which blurs the meeting point for
// people who aren't confirmed yet; RSVPs, approvals and removals go through database functions
// that enforce capacity and the waitlist. The host writes the events table directly.

const PAGE_SIZE = 30;
/** The map shows at most this many events per box; zooming in shows more. */
const MAP_LIMIT = 100;
const profileColumns = 'id, username, display_name, avatar_url, is_private';

export const eventKeys = {
  all: ['events'] as const,
  detail: (eventId: string) => [...eventKeys.all, 'detail', eventId] as const,
  attendees: (eventId: string, status: AttendeeStatus) =>
    [...eventKeys.detail(eventId), 'attendees', status] as const,
  discover: (filters: EventFilters) => [...eventKeys.all, 'discover', filtersKey(filters)] as const,
  map: (filters: EventFilters) => [...eventKeys.all, 'map', filtersKey(filters)] as const,
  mine: () => [...eventKeys.all, 'mine'] as const,
};

type EventRow = Database['public']['Views']['shared_events']['Row'];
type EventInsert = Database['public']['Tables']['events']['Insert'];

function toEvent(row: EventRow): TravelEvent {
  return {
    id: row.id!,
    host: {
      id: row.host_id!,
      username: row.host_username,
      displayName: row.host_name,
      avatarUrl: row.host_avatar_url,
    },
    tripId: row.trip_id,
    kind: row.kind!,
    title: row.title!,
    description: row.description,
    startsAt: row.starts_at!,
    endsAt: row.ends_at,
    location: parseEwkbPoint(row.location as string),
    mapLocation: parseEwkbPoint(row.map_location as string),
    placeName: row.place_name,
    meetingNote: row.meeting_note,
    exactLocation: row.exact_location ?? false,
    city: row.city,
    countryCode: row.country_code,
    capacity: row.capacity,
    visibility: row.visibility as EventVisibility,
    requiresApproval: row.requires_approval ?? false,
    hideExactLocation: row.hide_exact_location ?? false,
    cancelledAt: row.cancelled_at,
    createdAt: row.created_at!,
    goingCount: row.going_count ?? 0,
    maybeCount: row.maybe_count ?? 0,
    waitlistCount: row.waitlist_count ?? 0,
    requestedCount: row.requested_count,
    myStatus: row.my_status,
    removed: row.removed ?? false,
  };
}

function toEventColumns(draft: EventDraft) {
  return {
    kind: draft.kind,
    title: draft.title.trim(),
    description: draft.description?.trim() || null,
    starts_at: draft.startsAt,
    ends_at: draft.endsAt,
    location: toEwkt(draft.location),
    place_name: draft.placeName?.trim() || null,
    meeting_note: draft.meetingNote?.trim() || null,
    capacity: draft.capacity,
    visibility: draft.visibility,
    requires_approval: draft.requiresApproval,
    hide_exact_location: draft.hideExactLocation,
    trip_id: draft.tripId,
  };
}

/** Keyset cursor: the last event loaded. */
type Cursor = { startsAt: string; id: string } | null;

async function discover(filters: EventFilters, cursor: Cursor, limit: number) {
  const box = filters.box ? normalizeBox(filters.box) : null;
  const { data, error } = await supabase.rpc('discover_events', {
    p_west: box?.west,
    p_south: box?.south,
    p_east: box?.east,
    p_north: box?.north,
    p_from: filters.from,
    p_to: filters.to,
    p_kinds: filters.kinds?.length ? filters.kinds : undefined,
    p_city: filters.city?.trim() || undefined,
    p_after_starts_at: cursor?.startsAt,
    p_after_id: cursor?.id,
    p_limit: limit,
  });
  if (error) throw error;
  return data.map(toEvent);
}

// ── Reading ─────────────────────────────────────────────────────────────

export function useEvent(eventId: string) {
  return useQuery({
    queryKey: eventKeys.detail(eventId),
    queryFn: async (): Promise<TravelEvent | null> => {
      const { data, error } = await supabase
        .from('shared_events')
        .select('*')
        .eq('id', eventId)
        .maybeSingle();
      if (error) throw error;
      return data ? toEvent(data) : null;
    },
  });
}

/** The discover list: upcoming events matching the filters, soonest first. */
export function useDiscoverEvents(filters: EventFilters) {
  return useInfiniteQuery({
    queryKey: eventKeys.discover(filters),
    initialPageParam: null as Cursor,
    getNextPageParam: (lastPage: TravelEvent[]): Cursor | undefined => {
      const last = lastPage.at(-1);
      return lastPage.length < PAGE_SIZE || !last
        ? undefined
        : { startsAt: last.startsAt, id: last.id };
    },
    queryFn: ({ pageParam }) => discover(filters, pageParam, PAGE_SIZE),
  });
}

/** Events inside the visible map box (soonest first, at most MAP_LIMIT). */
export function useMapEvents(filters: EventFilters & { box: EventFilters['box'] }, enabled = true) {
  return useQuery({
    queryKey: eventKeys.map(filters),
    enabled: enabled && !!filters.box,
    placeholderData: (previous) => previous,
    queryFn: () => discover(filters, null, MAP_LIMIT),
  });
}

/** Events I host or have answered, from yesterday on, soonest first. */
export function useMyEvents() {
  const myId = useAuth().session?.user.id;
  return useInfiniteQuery({
    queryKey: eventKeys.mine(),
    enabled: !!myId,
    initialPageParam: 0,
    getNextPageParam: (lastPage: TravelEvent[], allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
    queryFn: async ({ pageParam }) => {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('shared_events')
        .select('*')
        .or(`host_id.eq.${myId},my_status.in.(going,maybe,waitlist,requested)`)
        .gte('starts_at', since)
        .order('starts_at', { ascending: true })
        .order('id', { ascending: true })
        .range(pageParam * PAGE_SIZE, pageParam * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      return data.map(toEvent);
    },
  });
}

type AttendeeRow = {
  status: AttendeeStatus;
  waitlisted_at: string | null;
  updated_at: string;
  person: ProfileRow | null;
};

/**
 * People with one status: the guest list ('going', 'maybe') for the host and confirmed
 * attendees; the waitlist and requests for the host. Waitlist in its order, others newest first.
 */
export function useEventAttendees(eventId: string, status: AttendeeStatus, enabled = true) {
  return useInfiniteQuery({
    queryKey: eventKeys.attendees(eventId, status),
    enabled,
    initialPageParam: 0,
    getNextPageParam: (lastPage: Attendee[], allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
    queryFn: async ({ pageParam }): Promise<Attendee[]> => {
      let query = supabase
        .from('event_attendees')
        .select(
          `status, waitlisted_at, updated_at, person:profiles!event_attendees_user_id_fkey(${profileColumns})`,
        )
        .eq('event_id', eventId)
        .eq('status', status)
        .is('removed_at', null);
      query =
        status === 'waitlist'
          ? query.order('waitlisted_at', { ascending: true })
          : query.order('updated_at', { ascending: false });
      const { data, error } = await query
        .order('user_id', { ascending: true })
        .range(pageParam * PAGE_SIZE, pageParam * PAGE_SIZE + PAGE_SIZE - 1);
      if (error) throw error;
      return (data as AttendeeRow[]).flatMap((row) =>
        row.person
          ? [
              {
                person: toPerson(row.person),
                status: row.status,
                waitlistedAt: row.waitlisted_at,
                since: row.updated_at,
              },
            ]
          : [],
      );
    },
  });
}

// ── Hosting ─────────────────────────────────────────────────────────────

function useInvalidateEvent() {
  const queryClient = useQueryClient();
  return (eventId?: string) =>
    eventId
      ? Promise.all([
          queryClient.invalidateQueries({ queryKey: eventKeys.detail(eventId) }),
          queryClient.invalidateQueries({ queryKey: eventKeys.mine() }),
          queryClient.invalidateQueries({ queryKey: [...eventKeys.all, 'discover'] }),
          queryClient.invalidateQueries({ queryKey: [...eventKeys.all, 'map'] }),
        ])
      : queryClient.invalidateQueries({ queryKey: eventKeys.all });
}

/** Returns the new event's id. */
export function useCreateEvent() {
  const invalidate = useInvalidateEvent();
  return useMutation({
    mutationFn: async (draft: EventDraft) => {
      const { data, error } = await supabase
        .from('events')
        // area_location and map_location are filled in by the database (events_before_write).
        .insert(toEventColumns(draft) as EventInsert)
        .select('id')
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => invalidate(),
  });
}

export function useUpdateEvent(eventId: string) {
  const invalidate = useInvalidateEvent();
  return useMutation({
    mutationFn: async (draft: EventDraft) => {
      const { error } = await supabase
        .from('events')
        .update(toEventColumns(draft))
        .eq('id', eventId);
      if (error) throw error;
    },
    onSettled: () => invalidate(eventId),
  });
}

/** Cancelling is final; guests still see the event, marked cancelled. */
export function useCancelEvent(eventId: string) {
  const invalidate = useInvalidateEvent();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('events')
        .update({ cancelled_at: new Date().toISOString() })
        .eq('id', eventId);
      if (error) throw error;
    },
    onSettled: () => invalidate(eventId),
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (eventId: string) => {
      const { error } = await supabase.from('events').delete().eq('id', eventId);
      if (error) throw error;
    },
    onSuccess: (_data, eventId) => {
      queryClient.removeQueries({ queryKey: eventKeys.detail(eventId) });
      return queryClient.invalidateQueries({ queryKey: eventKeys.all });
    },
  });
}

/** Approve (true) or decline (false) a request. Returns 'going', 'waitlist' or 'declined'. */
export function useRespondToEventRequest(eventId: string) {
  const invalidate = useInvalidateEvent();
  return useMutation({
    mutationFn: async ({ userId, approve }: { userId: string; approve: boolean }) => {
      const { data, error } = await supabase.rpc('respond_to_event_request', {
        p_event_id: eventId,
        p_user_id: userId,
        p_approve: approve,
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => invalidate(eventId),
  });
}

/** Removed guests can't RSVP again; their spot goes to the waitlist. */
export function useRemoveAttendee(eventId: string) {
  const invalidate = useInvalidateEvent();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('remove_event_attendee', {
        p_event_id: eventId,
        p_user_id: userId,
      });
      if (error) throw error;
    },
    onSettled: () => invalidate(eventId),
  });
}

// ── Attending ───────────────────────────────────────────────────────────

/** Returns where I ended up: 'going', 'waitlist' (full), 'requested' (needs approval), … */
export function useRsvp(eventId: string) {
  const invalidate = useInvalidateEvent();
  return useMutation({
    mutationFn: async (choice: RsvpChoice): Promise<AttendeeStatus> => {
      const { data, error } = await supabase.rpc('rsvp_event', {
        p_event_id: eventId,
        p_status: choice,
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => invalidate(eventId),
  });
}

export function useReportEvent() {
  return useMutation({
    mutationFn: async (report: {
      eventId?: string;
      userId?: string;
      messageId?: string;
      reason: ReportReason;
      details?: string;
    }) => {
      const { error } = await supabase.from('event_reports').insert({
        event_id: report.eventId ?? null,
        reported_user_id: report.userId ?? null,
        message_id: report.messageId ?? null,
        reason: report.reason,
        details: report.details?.trim() || null,
      });
      if (error) throw error;
    },
  });
}
