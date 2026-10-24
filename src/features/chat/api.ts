import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';

import { isTempId, tempId } from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import { toPerson } from '../social/people';
import type { Person } from '../social/types';

// Chat for a trip (group_trips_planning migration) or an event (events migration).
// Trips: members, viewers included, read and post; the owner and co-organizers delete any message.
// Events: the host and confirmed guests read and post (text only); the host deletes any message,
// and messages from people I've blocked never arrive. Senders edit and delete their own.
// Sender names come from the roster (trip members, event guests), not from each message.

const PAGE_SIZE = 40;

/** Which chat: a group trip's or an event's. */
export type ChatRoom = { kind: 'trip' | 'event'; id: string };

const roomColumn = (room: ChatRoom) => (room.kind === 'trip' ? 'trip_id' : 'event_id');

export const chatKeys = {
  all: ['chat'] as const,
  room: (room: ChatRoom) => [...chatKeys.all, room.kind, room.id] as const,
};

export type Message = {
  id: string;
  /** One of tripId and eventId is set. */
  tripId: string | null;
  eventId: string | null;
  senderId: string;
  body: string | null;
  mediaId: string | null;
  createdAt: string;
  editedAt: string | null;
};

type MessageRow = {
  id: string;
  trip_id: string | null;
  event_id: string | null;
  sender_id: string;
  body: string | null;
  media_id: string | null;
  created_at: string;
  edited_at: string | null;
};

const messageColumns = 'id, trip_id, event_id, sender_id, body, media_id, created_at, edited_at';

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    tripId: row.trip_id,
    eventId: row.event_id,
    senderId: row.sender_id,
    body: row.body,
    mediaId: row.media_id,
    createdAt: row.created_at,
    editedAt: row.edited_at,
  };
}

/** Pages go back in time from the newest message. The cursor is the oldest message loaded. */
type Cursor = { createdAt: string; id: string } | null;
type ChatPages = InfiniteData<Message[], Cursor>;

/** Newest first, so a FlashList can render it inverted. */
const byNewest = (a: Message, b: Message) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

function upsertMessage(data: ChatPages | undefined, message: Message): ChatPages | undefined {
  if (!data) return data;
  const exists = data.pages.some((page) => page.some((m) => m.id === message.id));
  if (exists) {
    return {
      ...data,
      pages: data.pages.map((page) => page.map((m) => (m.id === message.id ? message : m))),
    };
  }
  const [first = [], ...rest] = data.pages;
  return { ...data, pages: [[message, ...first].sort(byNewest), ...rest] };
}

function removeMessage(data: ChatPages | undefined, id: string): ChatPages | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((page) => page.filter((m) => m.id !== id)) };
}

/** Inserts, edits and deletes in one room while mounted. RLS decides what each subscriber gets. */
function useRoomChanges(
  room: ChatRoom,
  onChange: (payload: RealtimePostgresChangesPayload<MessageRow>) => void,
) {
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });

  const { kind, id } = room;
  useEffect(() => {
    const column = kind === 'trip' ? 'trip_id' : 'event_id';
    const channel = supabase
      .channel(`${kind}:${id}:messages`)
      .on<MessageRow>(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `${column}=eq.${id}` },
        (payload) => handler.current(payload),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [kind, id]);
}

/** The room's chat, newest first, kept live with Supabase Realtime while mounted. */
export function useMessages(room: ChatRoom, enabled = true) {
  const queryClient = useQueryClient();
  const key = chatKeys.room(room);

  useRoomChanges(room, (payload) => {
    if (payload.eventType === 'DELETE') {
      const id = payload.old.id;
      if (id) queryClient.setQueryData<ChatPages>(key, (data) => removeMessage(data, id));
    } else {
      queryClient.setQueryData<ChatPages>(key, (data) =>
        upsertMessage(data, toMessage(payload.new)),
      );
    }
  });

  return useInfiniteQuery({
    queryKey: key,
    enabled,
    initialPageParam: null as Cursor,
    getNextPageParam: (lastPage: Message[]): Cursor | undefined => {
      const oldest = lastPage.filter((m) => !isTempId(m.id)).at(-1);
      return lastPage.length < PAGE_SIZE || !oldest
        ? undefined
        : { createdAt: oldest.createdAt, id: oldest.id };
    },
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from('messages')
        .select(messageColumns)
        .eq(roomColumn(room), room.id)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(PAGE_SIZE);
      if (pageParam) {
        query = query.or(
          `created_at.lt.${pageParam.createdAt},and(created_at.eq.${pageParam.createdAt},id.lt.${pageParam.id})`,
        );
      }
      const { data, error } = await query;
      if (error) throw error;
      return data.map(toMessage);
    },
  });
}

export function useSendMessage(room: ChatRoom) {
  const queryClient = useQueryClient();
  const myId = useAuth().session?.user.id;
  const key = chatKeys.room(room);
  return useMutation({
    mutationFn: async ({
      body,
      mediaId = null,
    }: {
      body: string | null;
      /** Trip chats only: event chat is text only. */
      mediaId?: string | null;
    }) => {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          ...(room.kind === 'trip' ? { trip_id: room.id } : { event_id: room.id }),
          body: body?.trim() || null,
          media_id: mediaId,
        })
        .select(messageColumns)
        .single();
      if (error) throw error;
      return toMessage(data);
    },
    onMutate: async ({ body, mediaId = null }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const optimistic: Message = {
        id: tempId(),
        tripId: room.kind === 'trip' ? room.id : null,
        eventId: room.kind === 'event' ? room.id : null,
        senderId: myId ?? '',
        body: body?.trim() || null,
        mediaId,
        createdAt: new Date().toISOString(),
        editedAt: null,
      };
      queryClient.setQueryData<ChatPages>(key, (data) => upsertMessage(data, optimistic));
      return { optimisticId: optimistic.id };
    },
    onError: (_error, _input, context) => {
      if (context)
        queryClient.setQueryData<ChatPages>(key, (d) => removeMessage(d, context.optimisticId));
    },
    // Swap the placeholder for the saved row (Realtime may have added it already).
    onSuccess: (message, _input, context) =>
      queryClient.setQueryData<ChatPages>(key, (data) =>
        upsertMessage(removeMessage(data, context.optimisticId), message),
      ),
  });
}

export function useEditMessage(room: ChatRoom) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: string }) => {
      const { data, error } = await supabase
        .from('messages')
        .update({ body: body.trim() })
        .eq('id', id)
        .select(messageColumns)
        .single();
      if (error) throw error;
      return toMessage(data);
    },
    onSuccess: (message) =>
      queryClient.setQueryData<ChatPages>(chatKeys.room(room), (data) =>
        upsertMessage(data, message),
      ),
  });
}

export function useDeleteMessage(room: ChatRoom) {
  const queryClient = useQueryClient();
  const key = chatKeys.room(room);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('messages').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ChatPages>(key);
      queryClient.setQueryData<ChatPages>(key, (data) => removeMessage(data, id));
      return { previous };
    },
    onError: (_error, _id, context) => queryClient.setQueryData(key, context?.previous),
  });
}

/** Names and avatars for the people in a chat, looked up by id (profiles are readable when signed in). */
export function useChatPeople(ids: string[]) {
  const unique = [...new Set(ids)].sort();
  return useQuery({
    queryKey: [...chatKeys.all, 'people', unique],
    enabled: unique.length > 0,
    staleTime: 5 * 60 * 1000,
    placeholderData: (previous) => previous,
    queryFn: async (): Promise<Record<string, Person>> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, is_private')
        .in('id', unique);
      if (error) throw error;
      return Object.fromEntries(data.map((row) => [row.id, toPerson(row)]));
    },
  });
}
