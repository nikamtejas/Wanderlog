import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { isTempId, tempId } from '@/lib/infinitePages';
import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import { useTripChanges } from '../groups/realtime';

// Group chat for a trip (group_trips_planning migration). Members, viewers included, read and
// post; senders edit and delete their own messages, the owner and co-organizers delete any.
// Sender names and colors come from the trip roster (useTripMembers), not from each message.

const PAGE_SIZE = 40;

export const chatKeys = {
  all: ['chat'] as const,
  trip: (tripId: string) => [...chatKeys.all, 'trip', tripId] as const,
};

export type Message = {
  id: string;
  /** null for event chat messages (events migration). */
  tripId: string | null;
  senderId: string;
  body: string | null;
  mediaId: string | null;
  createdAt: string;
  editedAt: string | null;
};

type MessageRow = {
  id: string;
  trip_id: string | null;
  sender_id: string;
  body: string | null;
  media_id: string | null;
  created_at: string;
  edited_at: string | null;
};

const messageColumns = 'id, trip_id, sender_id, body, media_id, created_at, edited_at';

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    tripId: row.trip_id,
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

/** The trip's chat, newest first, kept live with Supabase Realtime while mounted. */
export function useMessages(tripId: string) {
  const queryClient = useQueryClient();
  const key = chatKeys.trip(tripId);

  useTripChanges<MessageRow>(tripId, 'messages', (payload) => {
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
        .eq('trip_id', tripId)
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

export function useSendMessage(tripId: string) {
  const queryClient = useQueryClient();
  const myId = useAuth().session?.user.id;
  const key = chatKeys.trip(tripId);
  return useMutation({
    mutationFn: async ({
      body,
      mediaId = null,
    }: {
      body: string | null;
      mediaId?: string | null;
    }) => {
      const { data, error } = await supabase
        .from('messages')
        .insert({ trip_id: tripId, body: body?.trim() || null, media_id: mediaId })
        .select(messageColumns)
        .single();
      if (error) throw error;
      return toMessage(data);
    },
    onMutate: async ({ body, mediaId = null }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const optimistic: Message = {
        id: tempId(),
        tripId,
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

export function useEditMessage(tripId: string) {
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
      queryClient.setQueryData<ChatPages>(chatKeys.trip(tripId), (data) =>
        upsertMessage(data, message),
      ),
  });
}

export function useDeleteMessage(tripId: string) {
  const queryClient = useQueryClient();
  const key = chatKeys.trip(tripId);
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
