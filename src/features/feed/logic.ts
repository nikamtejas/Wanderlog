import { strings } from '@/lib/strings';
import type { Json } from '@/types/database';

import type { Comment, CommentThread, FeedItem, FeedPhoto } from './types';

export type FeedRow = {
  id: string;
  trip_id: string;
  trip_title: string;
  author_id: string;
  author_username: string | null;
  author_display_name: string | null;
  author_avatar_url: string | null;
  author_is_private: boolean;
  title: string | null;
  story: string | null;
  place_name: string | null;
  country_code: string | null;
  arrived_at: string;
  created_at: string;
  photos: Json;
  like_count: number;
  comment_count: number;
  liked: boolean;
  bookmarked: boolean;
};

function toPhotos(value: Json): FeedPhoto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
    const { id, object_key: objectKey, width, height } = entry;
    if (typeof id !== 'string' || typeof objectKey !== 'string') return [];
    return [
      {
        id,
        objectKey,
        width: typeof width === 'number' ? width : null,
        height: typeof height === 'number' ? height : null,
      },
    ];
  });
}

export function toFeedItem(row: FeedRow): FeedItem {
  return {
    id: row.id,
    tripId: row.trip_id,
    tripTitle: row.trip_title,
    author: {
      id: row.author_id,
      username: row.author_username,
      displayName: row.author_display_name,
      avatarUrl: row.author_avatar_url,
      isPrivate: row.author_is_private,
    },
    title: row.title,
    story: row.story,
    placeName: row.place_name,
    countryCode: row.country_code,
    arrivedAt: row.arrived_at,
    createdAt: row.created_at,
    photos: toPhotos(row.photos),
    likeCount: row.like_count,
    commentCount: row.comment_count,
    liked: row.liked,
    bookmarked: row.bookmarked,
  };
}

/** The like change to show right away; the count never drops below zero. */
export function toggledLike(item: Pick<FeedItem, 'liked' | 'likeCount'>) {
  return item.liked
    ? { liked: false, likeCount: Math.max(0, item.likeCount - 1) }
    : { liked: true, likeCount: item.likeCount + 1 };
}

/**
 * Groups comments (loaded oldest first) into threads. A reply whose first comment isn't loaded
 * (deleted, or hidden by a block) is dropped, since it would make no sense on its own.
 */
export function threadComments(comments: readonly Comment[]): CommentThread[] {
  const threads: CommentThread[] = [];
  const byId = new Map<string, CommentThread>();
  for (const comment of comments) {
    if (comment.parentId === null) {
      const thread = { ...comment, replies: [] };
      threads.push(thread);
      byId.set(comment.id, thread);
    } else {
      byId.get(comment.parentId)?.replies.push(comment);
    }
  }
  return threads;
}

/** Trimmed text, or null when there's nothing to post. */
export function cleanCommentBody(body: string): string | null {
  const trimmed = body.trim();
  return trimmed.length > 0 && trimmed.length <= COMMENT_MAX_LENGTH ? trimmed : null;
}

export const COMMENT_MAX_LENGTH = 2000;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const yearFormat = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** "now", "5m", "3h", "2d", then "May 1" (this year) or "May 1, 2025". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const diff = now.getTime() - then.getTime();
  const t = strings.feed.time;
  if (diff < MINUTE) return t.now;
  if (diff < HOUR) return t.minutes(Math.floor(diff / MINUTE));
  if (diff < DAY) return t.hours(Math.floor(diff / HOUR));
  if (diff < WEEK) return t.days(Math.floor(diff / DAY));
  return then.getFullYear() === now.getFullYear()
    ? dateFormat.format(then)
    : yearFormat.format(then);
}
