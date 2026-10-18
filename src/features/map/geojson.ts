import type { Feature, FeatureCollection, LineString, Point } from 'geojson';

import { groupStepsByDay } from '../steps/grouping';
import type { Step } from '../steps/types';

/** [west, south, east, north], the order MapLibre's camera expects. */
export type Bounds = [number, number, number, number];

/**
 * One color per trip day, cycling after eight. Mid-tone and saturated enough to read
 * on both the light (positron) and dark map styles, and to sit behind white numbers.
 */
export const dayColors = [
  '#2F6B4F', // pine (the app accent)
  '#C2683D', // terracotta
  '#3E6FA8', // lake blue
  '#B08A1E', // ochre
  '#8A4F8C', // plum
  '#1F8A8A', // teal
  '#A8433F', // brick
  '#6B7F2A', // olive
] as const;

export function dayColor(dayNumber: number): string {
  const index = (((dayNumber - 1) % dayColors.length) + dayColors.length) % dayColors.length;
  return dayColors[index] ?? dayColors[0];
}

export type StepPointProps = { id: string; number: number; day: number; color: string };
export type RouteProps = { day: number; color: string };

export type TripMapData = {
  points: FeatureCollection<Point, StepPointProps>;
  route: FeatureCollection<LineString, RouteProps>;
  bounds: Bounds | null;
};

const lngLat = (step: Pick<Step, 'lat' | 'lng'>): [number, number] => [step.lng, step.lat];

/**
 * Numbered step points and the route Day 1 → last day, split into one line per day so
 * each day gets its own color. Each day's line starts at the previous day's last step,
 * so the route stays continuous.
 */
export function buildTripMapData(steps: readonly Step[], tripStart: string): TripMapData {
  const groups = groupStepsByDay(steps, tripStart);
  const points: Feature<Point, StepPointProps>[] = [];
  const route: Feature<LineString, RouteProps>[] = [];
  let previous: [number, number] | null = null;
  let number = 0;

  for (const group of groups) {
    const color = dayColor(group.dayNumber);
    const line: [number, number][] = previous ? [previous] : [];
    for (const step of group.steps) {
      number += 1;
      const coordinates = lngLat(step);
      points.push({
        type: 'Feature',
        id: step.id,
        geometry: { type: 'Point', coordinates },
        properties: { id: step.id, number, day: group.dayNumber, color },
      });
      line.push(coordinates);
      previous = coordinates;
    }
    if (line.length >= 2) {
      route.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: line },
        properties: { day: group.dayNumber, color },
      });
    }
  }

  return {
    points: { type: 'FeatureCollection', features: points },
    route: { type: 'FeatureCollection', features: route },
    bounds: boundsOf(steps.map(lngLat)),
  };
}

export type WorldPointProps = { id: string; tripId: string };

export type WorldMapData = {
  points: FeatureCollection<Point, WorldPointProps>;
  /** ISO 3166-1 alpha-2 codes, sorted. */
  visitedCountries: string[];
  bounds: Bounds | null;
};

export function buildWorldMapData(
  steps: readonly Pick<Step, 'id' | 'tripId' | 'lat' | 'lng' | 'countryCode'>[],
): WorldMapData {
  const countries = new Set<string>();
  const features = steps.map((step): Feature<Point, WorldPointProps> => {
    if (step.countryCode) countries.add(step.countryCode.toUpperCase());
    return {
      type: 'Feature',
      id: step.id,
      geometry: { type: 'Point', coordinates: lngLat(step) },
      properties: { id: step.id, tripId: step.tripId },
    };
  });
  return {
    points: { type: 'FeatureCollection', features },
    visitedCountries: [...countries].sort(),
    bounds: boundsOf(steps.map(lngLat)),
  };
}

/** Degrees added around a single point so the camera doesn't zoom in to street level. */
const MIN_SPAN = 0.05;

/** Smallest box around the points; null when there are none. Doesn't handle the antimeridian. */
export function boundsOf(coordinates: readonly [number, number][]): Bounds | null {
  if (coordinates.length === 0) return null;
  let [west, south] = coordinates[0]!;
  let [east, north] = coordinates[0]!;
  for (const [lng, lat] of coordinates) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  const padLng = Math.max(0, (MIN_SPAN - (east - west)) / 2);
  const padLat = Math.max(0, (MIN_SPAN - (north - south)) / 2);
  return [west - padLng, south - padLat, east + padLng, north + padLat];
}
