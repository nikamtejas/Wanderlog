import type { IconName } from '@/components/ui';

import type { ProfileStats } from '../profiles/types';

// Milestones worth a small celebration. Worked out on the phone from my own footprint;
// which ones I've already seen is remembered on the device.

export type MilestoneId =
  | 'first_trip'
  | 'first_country'
  | 'countries_5'
  | 'countries_10'
  | 'countries_25'
  | 'countries_50'
  | 'km_1000'
  | 'km_10000'
  | 'km_earth'
  | 'places_100'
  | 'trips_10';

type MilestoneRule = {
  id: MilestoneId;
  icon: IconName;
  reached: (stats: ProfileStats & { places: number }) => boolean;
};

/** Around the equator, for "you've gone around the world". */
export const EARTH_KM = 40_075;

/** In the order they're usually reached; a later one wins when several arrive at once. */
export const MILESTONES: readonly MilestoneRule[] = [
  { id: 'first_trip', icon: 'map-outline', reached: (s) => s.trips >= 1 },
  { id: 'first_country', icon: 'flag-outline', reached: (s) => s.countries >= 1 },
  { id: 'countries_5', icon: 'flag-outline', reached: (s) => s.countries >= 5 },
  { id: 'trips_10', icon: 'albums-outline', reached: (s) => s.trips >= 10 },
  { id: 'km_1000', icon: 'navigate-outline', reached: (s) => s.km >= 1_000 },
  { id: 'places_100', icon: 'location-outline', reached: (s) => s.places >= 100 },
  { id: 'countries_10', icon: 'earth-outline', reached: (s) => s.countries >= 10 },
  { id: 'km_10000', icon: 'airplane-outline', reached: (s) => s.km >= 10_000 },
  { id: 'countries_25', icon: 'earth-outline', reached: (s) => s.countries >= 25 },
  { id: 'km_earth', icon: 'planet-outline', reached: (s) => s.km >= EARTH_KM },
  { id: 'countries_50', icon: 'trophy-outline', reached: (s) => s.countries >= 50 },
];

export function reachedMilestones(stats: ProfileStats & { places: number }): MilestoneId[] {
  return MILESTONES.filter((rule) => rule.reached(stats)).map((rule) => rule.id);
}

/**
 * The milestone to celebrate now, or null. `seen` is null the first time (nothing remembered
 * yet): everything already reached is taken as seen, so nobody gets a pile of old news.
 */
export function milestoneToCelebrate(
  reached: readonly MilestoneId[],
  seen: readonly MilestoneId[] | null,
): MilestoneId | null {
  if (seen === null) return null;
  const seenSet = new Set(seen);
  const fresh = reached.filter((id) => !seenSet.has(id));
  return fresh.at(-1) ?? null;
}

export const milestoneIcon = (id: MilestoneId): IconName =>
  MILESTONES.find((rule) => rule.id === id)?.icon ?? 'star-outline';
