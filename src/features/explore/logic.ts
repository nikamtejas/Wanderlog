import type { Database } from '@/types/database';

import { daysBetween } from '../trips/dates';
import type { ExploreBadge, ExploreSort, ExploreTrip } from './types';

export type ExploreRow = Database['public']['Functions']['explore_trips']['Returns'][number];

export const EXPLORE_PAGE_SIZE = 20;
/** The database stops ranking after this many trips. */
export const EXPLORE_MAX_OFFSET = 500;
/** Cards that get a "#1 Most liked" / "Trending #2" badge. */
export const BADGE_RANKS = 3;

export function toExploreTrip(row: ExploreRow): ExploreTrip {
  return {
    id: row.id,
    title: row.title,
    description: row.description?.trim() || null,
    startDate: row.start_date,
    endDate: row.end_date,
    owner: {
      id: row.owner_id,
      username: row.owner_username,
      displayName: row.owner_display_name,
      avatarUrl: row.owner_avatar_url,
      // Explore only lists public accounts.
      isPrivate: false,
    },
    stepCount: row.step_count,
    countries: row.countries ?? [],
    likeCount: row.like_count,
    recentLikeCount: row.recent_like_count,
    rank: row.rank,
    cover:
      row.cover_id && row.cover_object_key
        ? {
            id: row.cover_id,
            objectKey: row.cover_object_key,
            width: row.cover_width,
            height: row.cover_height,
          }
        : null,
  };
}

/** Offset of the next page, or undefined at the end (short page or the ranking's limit). */
export function nextExploreOffset(
  lastPage: readonly unknown[],
  loaded: number,
): number | undefined {
  if (lastPage.length < EXPLORE_PAGE_SIZE || loaded >= EXPLORE_MAX_OFFSET) return undefined;
  return loaded;
}

/**
 * The top few earn a badge, but only for real activity: "Most liked" needs likes, and
 * "Trending" needs likes this week, so a quiet week shows no hollow badges.
 */
export function exploreBadge(
  trip: Pick<ExploreTrip, 'rank' | 'likeCount' | 'recentLikeCount'>,
  sort: ExploreSort,
): ExploreBadge {
  if (trip.rank > BADGE_RANKS) return null;
  if (sort === 'top') return trip.likeCount > 0 ? { kind: 'mostLiked', rank: trip.rank } : null;
  return trip.recentLikeCount > 0 ? { kind: 'trending', rank: trip.rank } : null;
}

/** 999 → "999", 1200 → "1.2k", 25000 → "25k", 1500000 → "1.5M". */
export function compactCount(value: number): string {
  const scaled = (n: number, unit: string) => {
    const rounded = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
    return `${rounded}${unit}`;
  };
  if (value >= 1_000_000) return scaled(value / 1_000_000, 'M');
  if (value >= 1000) return scaled(value / 1000, 'k');
  return String(Math.max(0, value));
}

/** "PT" → 🇵🇹 (regional indicator letters); anything else → empty. */
export function flagEmoji(code: string): string {
  if (!/^[A-Z]{2}$/i.test(code)) return '';
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65),
  );
}

/** Days from first to last day, counting both (a trip without an end yet counts as one). */
export const tripDays = (trip: Pick<ExploreTrip, 'startDate' | 'endDate'>) =>
  trip.endDate ? Math.max(1, daysBetween(trip.startDate, trip.endDate) + 1) : 1;
