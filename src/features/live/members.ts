import { getInitials } from '@/components/ui';

import { memberColor } from '../groups/colors';
import type { TripMember } from '../groups/types';
import { personName } from '../social/people';
import type { LiveLocation, LiveMember } from './types';

/** Send a position at most this often while sharing (the OS may deliver more). */
export const MIN_SEND_INTERVAL_MS = 20_000;

export const shouldSend = (lastSentAt: number | null, now: number) =>
  lastSentAt === null || now - lastSentAt >= MIN_SEND_INTERVAL_MS;

/**
 * Joins live positions with the roster for the map: drops expired shares (the database
 * hides them too, but a screen can stay open past the expiry) and anyone no longer on
 * the trip. My own marker comes last so it is drawn on top.
 */
export function toLiveMembers(
  locations: readonly LiveLocation[],
  roster: readonly TripMember[],
  myId: string | undefined,
  now: number,
): LiveMember[] {
  const byId = new Map(roster.map((member) => [member.person.id, member]));
  return locations
    .filter((location) => Date.parse(location.expiresAt) > now)
    .flatMap((location) => {
      const member = byId.get(location.userId);
      if (!member) return [];
      const name = personName(member.person);
      return [
        {
          ...location,
          name,
          initials: getInitials(name),
          color: memberColor(member.color),
          isMe: location.userId === myId,
        },
      ];
    })
    .sort((a, b) => Number(a.isMe) - Number(b.isMe));
}

/** Live markers are selected on the map as `live:<userId>`, so they never clash with step ids. */
export const liveSelectionId = (userId: string) => `live:${userId}`;

/** Whole minutes since the last fix, for "updated 3 min ago". */
export const minutesAgo = (recordedAt: string, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(recordedAt)) / 60_000));
