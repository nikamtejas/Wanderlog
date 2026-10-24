import type { Database } from '@/types/database';

import type { Person } from '../social/types';

export type ReportReason = Database['public']['Enums']['report_reason'];

/** Which list the Feed tab shows. */
export type FeedScope = 'following' | 'saved';

export type FeedPhoto = {
  id: string;
  objectKey: string;
  width: number | null;
  height: number | null;
};

/** One step in the feed, already blurred and filtered for me by feed_page. */
export type FeedItem = {
  id: string;
  tripId: string;
  tripTitle: string;
  author: Person;
  title: string | null;
  story: string | null;
  placeName: string | null;
  countryCode: string | null;
  arrivedAt: string;
  createdAt: string;
  photos: FeedPhoto[];
  likeCount: number;
  commentCount: number;
  liked: boolean;
  bookmarked: boolean;
};

/** Keyset cursor: the last row of the previous page. */
export type FeedCursor = { createdAt: string; id: string } | null;

export type Comment = {
  id: string;
  stepId: string;
  parentId: string | null;
  author: Person;
  body: string;
  createdAt: string;
  editedAt: string | null;
};

/** A first comment and its replies, oldest first. */
export type CommentThread = Comment & { replies: Comment[] };

/** What can be reported: a step, a comment or a person. */
export type ReportTarget =
  | { kind: 'step'; stepId: string; userId: string }
  | { kind: 'comment'; commentId: string; userId: string }
  | { kind: 'user'; userId: string }
  /** userId is the host; the report goes to event_reports. */
  | { kind: 'event'; eventId: string; userId: string }
  | { kind: 'event_message'; messageId: string; userId: string };
