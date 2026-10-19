import type { Database } from '@/types/database';

export type FollowStatus = Database['public']['Enums']['follow_status'];

/** Someone in a followers/following list, request inbox or search result. */
export type Person = {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  isPrivate: boolean;
};

/** A person with when the follow (or request) happened, for lists. */
export type Connection = { person: Person; since: string };

export type FollowCounts = { followers: number; following: number; requests: number | null };

/** What the follow button shows for one person or trip. */
export type FollowState = 'self' | 'none' | 'requested' | 'following';
