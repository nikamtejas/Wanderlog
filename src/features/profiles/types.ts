import type { Person } from '../social/types';
import type { Visibility } from '../trips/types';

/** Everything a profile page shows about a person. */
export type Profile = Person & { bio: string | null; createdAt: string };

/** What the Edit profile form saves. Empty strings clear the field. */
export type ProfileInput = {
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string | null;
};

export type ProfileStats = { countries: number; trips: number; days: number; km: number };

/** A place someone has been, as I may see it (blurred or without a location when they hide it). */
export type FootprintStep = {
  id: string;
  tripId: string;
  lat: number | null;
  lng: number | null;
  countryCode: string | null;
  arrivedAt: string;
};

export type FootprintTrip = { id: string; start_date: string; end_date: string | null };

/** Everything the stats and the world map need, loaded once per profile. */
export type Footprint = { trips: FootprintTrip[]; steps: FootprintStep[] };

/** One tile in the trip grid. */
export type ProfileTrip = {
  id: string;
  title: string;
  startDate: string;
  endDate: string | null;
  visibility: Visibility;
  /** First photo I may see, for the tile. */
  cover: { id: string; objectKey: string } | null;
};
