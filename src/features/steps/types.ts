import type { TripVisibility } from '../trips/types';
import type { LatLng } from './geo';

/** A place picked from search or the current location. */
export type Place = LatLng & {
  id: string;
  name: string;
  /** Full address line, for telling similar names apart. */
  address: string;
  countryCode: string | null; // ISO 3166-1 alpha-2, upper case
};

/** A step as the app uses it (location decoded, camelCase). */
export type Step = LatLng & {
  id: string;
  tripId: string;
  tripDayId: string | null;
  /** Who added it (group trips have several authors); missing on rows not yet synced. */
  authorId?: string;
  title: string | null;
  story: string | null;
  placeName: string | null;
  countryCode: string | null;
  arrivedAt: string; // ISO timestamp
  /** Server version, for offline conflict checks; missing on rows not yet synced. */
  updatedAt?: string;
  /** null = same as the trip */
  visibility: TripVisibility | null;
};

export type StepInput = {
  tripId: string;
  place: Pick<Place, 'name' | 'lat' | 'lng' | 'countryCode'>;
  arrivedAt: Date;
  title: string;
  story: string;
  visibility: TripVisibility | null;
};
