// Cache keys for the feed, apart from api.ts so following (social) can refresh the feed
// without the two modules importing each other.

import type { FeedScope } from './types';

export const feedKeys = {
  all: ['feed'] as const,
  lists: () => [...feedKeys.all, 'list'] as const,
  list: (scope: FeedScope) => [...feedKeys.lists(), scope] as const,
  comments: (stepId: string) => [...feedKeys.all, 'comments', stepId] as const,
  /** Likes of one step outside the feed (the step screen). */
  likes: (stepId: string) => [...feedKeys.all, 'likes', stepId] as const,
};
