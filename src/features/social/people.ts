import { strings } from '@/lib/strings';

import type { FollowState, FollowStatus, Person } from './types';

export type ProfileRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_private: boolean;
};

export function toPerson(row: ProfileRow): Person {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    isPrivate: row.is_private,
  };
}

export function personName(person: Pick<Person, 'displayName' | 'username'>): string {
  return person.displayName?.trim() || person.username || strings.social.traveller;
}

/** The follow button's state from my follow row (if any). */
export function followState(status: FollowStatus | null | undefined, isSelf: boolean): FollowState {
  if (isSelf) return 'self';
  if (status === 'accepted') return 'following';
  if (status === 'pending') return 'requested';
  return 'none';
}

/**
 * Turns what the user typed into a safe ILIKE pattern for PostgREST's or=() filter.
 * Commas, parentheses and quotes would break out of the filter; % and _ are wildcards.
 * Returns null when there's nothing left to search for.
 */
export function searchPattern(query: string): string | null {
  const cleaned = query
    .trim()
    .replace(/^@/, '')
    .replace(/[,()"'\\%_*:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 2 ? `%${cleaned}%` : null;
}
