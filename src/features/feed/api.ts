import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { supabase } from '@/lib/supabase';

import { useAuth } from '../auth/AuthProvider';
import { exploreKeys } from '../explore/api';
import { socialKeys } from '../social/api';
import { toPerson, type ProfileRow } from '../social/people';
import { feedKeys } from './keys';
import { toFeedItem, toggledLike } from './logic';
import type { Comment, FeedCursor, FeedItem, FeedScope, ReportReason, ReportTarget } from './types';

// The feed (social_feed migration). feed_page picks what I may see: steps of the people and
// trips I follow (or my bookmarks), blurred and filtered like everywhere else. Likes, comments
// and bookmarks are checked by RLS against the same rules; a block hides both sides.

const PAGE_SIZE = 20;
const COMMENT_PAGE_SIZE = 50;

type FeedPages = InfiniteData<FeedItem[], FeedCursor>;
type CommentPages = InfiniteData<Comment[], FeedCursor>;

const lastCursor = (
  page: { createdAt: string; id: string }[],
  size: number,
): FeedCursor | undefined => {
  const last = page.at(-1);
  return page.length < size || !last ? undefined : { createdAt: last.createdAt, id: last.id };
};

/** Newest first, kept fresh by pull to refresh and the "new steps" pill. */
export function useFeed(scope: FeedScope) {
  return useInfiniteQuery({
    queryKey: feedKeys.list(scope),
    initialPageParam: null as FeedCursor,
    getNextPageParam: (lastPage: FeedItem[]) => lastCursor(lastPage, PAGE_SIZE),
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc('feed_page', {
        p_saved: scope === 'saved',
        p_limit: PAGE_SIZE,
        ...(pageParam ? { p_before: pageParam.createdAt, p_before_id: pageParam.id } : {}),
      });
      if (error) throw error;
      return data.map(toFeedItem);
    },
  });
}

/** Applies a change to one step in every loaded feed list (Following and Saved). */
function patchFeedItem(queryClient: QueryClient, stepId: string, patch: Partial<FeedItem>) {
  queryClient.setQueriesData<FeedPages>({ queryKey: feedKeys.lists() }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) =>
            page.map((item) => (item.id === stepId ? { ...item, ...patch } : item)),
          ),
        }
      : data,
  );
}

function findFeedItem(queryClient: QueryClient, stepId: string): FeedItem | undefined {
  for (const [, data] of queryClient.getQueriesData<FeedPages>({ queryKey: feedKeys.lists() })) {
    for (const page of data?.pages ?? []) {
      const match = page.find((item) => item.id === stepId);
      if (match) return match;
    }
  }
  return undefined;
}

/**
 * Calls `onNewStep` when someone I follow posts a step. The database sends only the step id
 * to my private channel; the feed itself always comes from feed_page.
 */
export function useNewStepSignal(onNewStep: () => void) {
  const myId = useAuth().session?.user.id;
  const handler = useRef(onNewStep);
  useEffect(() => {
    handler.current = onNewStep;
  });

  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel(`feed:${myId}`, { config: { private: true } })
      .on('broadcast', { event: 'new_step' }, () => handler.current())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [myId]);
}

// ── Likes and bookmarks (optimistic) ────────────────────────────────────

export function useToggleLike() {
  const queryClient = useQueryClient();
  const myId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async ({ stepId, like }: { stepId: string; like: boolean }) => {
      const { error } = like
        ? await supabase.from('likes').insert({ step_id: stepId })
        : await supabase.from('likes').delete().eq('step_id', stepId).eq('user_id', myId!);
      // Liking twice (a double tap racing the button) is already the state we want.
      if (error && error.code !== '23505') throw error;
    },
    onMutate: async ({ stepId }) => {
      await queryClient.cancelQueries({ queryKey: feedKeys.lists() });
      const previous = findFeedItem(queryClient, stepId);
      if (previous) patchFeedItem(queryClient, stepId, toggledLike(previous));
      return { previous };
    },
    onError: (_error, { stepId }, context) => {
      if (context?.previous) {
        const { liked, likeCount } = context.previous;
        patchFeedItem(queryClient, stepId, { liked, likeCount });
      }
    },
    // Explore ranks trips by likes; mark it stale (it refetches only while on screen).
    onSettled: (_data, _error, { stepId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: exploreKeys.all }),
        queryClient.invalidateQueries({ queryKey: feedKeys.likes(stepId) }),
      ]),
  });
}

/** Likes on one step and whether I liked it, for the step screen (RLS hides blocked people). */
export function useStepLikes(stepId: string) {
  const myId = useAuth().session?.user.id;
  return useQuery({
    queryKey: feedKeys.likes(stepId),
    enabled: !!myId && stepId.length > 0,
    queryFn: async () => {
      const [all, mine] = await Promise.all([
        supabase
          .from('likes')
          .select('step_id', { count: 'exact', head: true })
          .eq('step_id', stepId),
        supabase
          .from('likes')
          .select('step_id')
          .eq('step_id', stepId)
          .eq('user_id', myId!)
          .maybeSingle(),
      ]);
      if (all.error) throw all.error;
      if (mine.error) throw mine.error;
      return { count: all.count ?? 0, liked: !!mine.data };
    },
  });
}

export function useToggleBookmark() {
  const queryClient = useQueryClient();
  const myId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async ({ stepId, save }: { stepId: string; save: boolean }) => {
      const { error } = save
        ? await supabase.from('bookmarks').insert({ step_id: stepId })
        : await supabase.from('bookmarks').delete().eq('step_id', stepId).eq('user_id', myId!);
      if (error && error.code !== '23505') throw error;
    },
    onMutate: async ({ stepId, save }) => {
      await queryClient.cancelQueries({ queryKey: feedKeys.lists() });
      patchFeedItem(queryClient, stepId, { bookmarked: save });
    },
    onError: (_error, { stepId, save }) =>
      patchFeedItem(queryClient, stepId, { bookmarked: !save }),
    // The Saved list picks up (or drops) the step next time it loads.
    onSettled: () => queryClient.invalidateQueries({ queryKey: feedKeys.list('saved') }),
  });
}

// ── Comments ────────────────────────────────────────────────────────────

type CommentRow = {
  id: string;
  step_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  author: ProfileRow | null;
};

const commentColumns =
  'id, step_id, parent_id, body, created_at, edited_at, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url, is_private)';

function toComments(rows: CommentRow[]): Comment[] {
  return rows.flatMap((row) =>
    row.author
      ? [
          {
            id: row.id,
            stepId: row.step_id,
            parentId: row.parent_id,
            author: toPerson(row.author),
            body: row.body,
            createdAt: row.created_at,
            editedAt: row.edited_at,
          },
        ]
      : [],
  );
}

/** A step's comments, oldest first (so a thread's first comment loads before its replies). */
export function useComments(stepId: string, enabled = true) {
  const queryClient = useQueryClient();
  const key = feedKeys.comments(stepId);

  // Live while the sheet is open. RLS decides which inserts and edits reach me.
  useEffect(() => {
    if (!enabled) return;
    const channel = supabase
      .channel(`comments:${stepId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments', filter: `step_id=eq.${stepId}` },
        () => void queryClient.invalidateQueries({ queryKey: feedKeys.comments(stepId) }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [stepId, enabled, queryClient]);

  return useInfiniteQuery({
    queryKey: key,
    enabled,
    initialPageParam: null as FeedCursor,
    getNextPageParam: (lastPage: Comment[]) => lastCursor(lastPage, COMMENT_PAGE_SIZE),
    queryFn: async ({ pageParam }) => {
      let query = supabase
        .from('comments')
        .select(commentColumns)
        .eq('step_id', stepId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(COMMENT_PAGE_SIZE);
      if (pageParam) {
        query = query.or(
          `created_at.gt.${pageParam.createdAt},and(created_at.eq.${pageParam.createdAt},id.gt.${pageParam.id})`,
        );
      }
      const { data, error } = await query;
      if (error) throw error;
      return toComments(data);
    },
  });
}

export function useAddComment(stepId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, parentId }: { body: string; parentId: string | null }) => {
      const { data, error } = await supabase
        .from('comments')
        .insert({ step_id: stepId, body, parent_id: parentId })
        .select(commentColumns)
        .single();
      if (error) throw error;
      return toComments([data])[0];
    },
    onSuccess: (comment) => {
      if (!comment) return;
      queryClient.setQueryData<CommentPages>(feedKeys.comments(stepId), (data) => {
        if (!data || data.pages.some((page) => page.some((c) => c.id === comment.id))) return data;
        const pages = data.pages.slice();
        pages[pages.length - 1] = [...(pages.at(-1) ?? []), comment];
        return { ...data, pages };
      });
      const item = findFeedItem(queryClient, stepId);
      if (item) patchFeedItem(queryClient, stepId, { commentCount: item.commentCount + 1 });
    },
  });
}

/** My own comment, or any comment on my step. Deleting a first comment removes its replies. */
export function useDeleteComment(stepId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await supabase.from('comments').delete().eq('id', commentId);
      if (error) throw error;
    },
    onSuccess: (_data, commentId) => {
      let removed = 0;
      queryClient.setQueryData<CommentPages>(feedKeys.comments(stepId), (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) =>
                page.filter((c) => {
                  const gone = c.id === commentId || c.parentId === commentId;
                  if (gone) removed += 1;
                  return !gone;
                }),
              ),
            }
          : data,
      );
      const item = findFeedItem(queryClient, stepId);
      if (item && removed > 0)
        patchFeedItem(queryClient, stepId, {
          commentCount: Math.max(0, item.commentCount - removed),
        });
    },
  });
}

// ── Report and block ────────────────────────────────────────────────────

export function useReport() {
  return useMutation({
    mutationFn: async ({
      target,
      reason,
      details,
    }: {
      target: ReportTarget;
      reason: ReportReason;
      details?: string;
    }) => {
      if (target.kind === 'event' || target.kind === 'event_message') {
        const { error } = await supabase.from('event_reports').insert({
          event_id: target.kind === 'event' ? target.eventId : null,
          message_id: target.kind === 'event_message' ? target.messageId : null,
          reported_user_id: target.userId,
          reason,
          details: details?.trim() || null,
        });
        if (error) throw error;
        return;
      }
      const { error } = await supabase.from('reports').insert({
        reason,
        details: details?.trim() || null,
        reported_user_id: target.userId,
        step_id: target.kind === 'step' ? target.stepId : null,
        comment_id: target.kind === 'comment' ? target.commentId : null,
      });
      if (error) throw error;
    },
  });
}

/** Blocks someone: their content disappears for me and mine for them, and follows end. */
export function useBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from('blocks').insert({ blocked_id: userId });
      // Already blocked is fine.
      if (error && error.code !== '23505') throw error;
    },
    onSuccess: (_data, userId) =>
      queryClient.setQueriesData<FeedPages>({ queryKey: feedKeys.lists() }, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => page.filter((item) => item.author.id !== userId)),
            }
          : data,
      ),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: feedKeys.all }),
        queryClient.invalidateQueries({ queryKey: socialKeys.all }),
      ]),
  });
}

export { feedKeys };
