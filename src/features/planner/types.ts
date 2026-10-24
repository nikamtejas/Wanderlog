import type { LatLng } from '../steps/geo';

/** A stop on a trip's plan, before (or while) travelling. */
export type PlannedStop = {
  id: string;
  tripId: string;
  createdBy: string;
  title: string | null;
  placeName: string | null;
  location: LatLng | null;
  countryCode: string | null;
  plannedDate: string | null; // 'YYYY-MM-DD'
  nights: number | null;
  estimatedCost: number | null;
  estimatedCurrency: string | null;
  note: string | null;
  position: number;
  /** The step it became once visited. */
  stepId: string | null;
  createdAt: string;
};

/** What the form edits. */
export type PlannedStopInput = Pick<
  PlannedStop,
  | 'title'
  | 'placeName'
  | 'location'
  | 'countryCode'
  | 'plannedDate'
  | 'nights'
  | 'estimatedCost'
  | 'estimatedCurrency'
  | 'note'
>;

export type TripBudget = { amount: number; currency: string };

/** The plan's estimate in one currency. */
export type PlanEstimate = {
  total: number;
  currency: string;
  /** Currencies without a rate yet (offline): left out of the total. */
  missing: string[];
};
