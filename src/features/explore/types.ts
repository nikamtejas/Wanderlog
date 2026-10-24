import type { FeedPhoto } from '../feed/types';
import type { Person } from '../social/types';

/** Trending weighs recent likes more; Top is all-time likes. */
export type ExploreSort = 'trending' | 'top';

/** A public trip on Explore, with only what a stranger may see counted (explore_trips). */
export type ExploreTrip = {
  id: string;
  title: string;
  description: string | null;
  startDate: string;
  endDate: string | null;
  owner: Person;
  stepCount: number;
  /** ISO country codes of its visible steps. */
  countries: string[];
  likeCount: number;
  /** Likes in the last 7 days. */
  recentLikeCount: number;
  /** 1-based place in the current ranking. */
  rank: number;
  cover: FeedPhoto | null;
};

/** The badge on the top few cards. */
export type ExploreBadge = { kind: 'mostLiked' | 'trending'; rank: number } | null;
