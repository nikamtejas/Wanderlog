import { strings } from '@/lib/strings';

import type { TripInput } from './types';

const e = strings.trips.errors;

export type TripErrors = Partial<Record<'title' | 'endDate', string>>;

export function validateTrip(input: TripInput): TripErrors {
  const errors: TripErrors = {};
  const title = input.title.trim();

  if (!title) errors.title = e.titleRequired;
  else if (title.length > 120) errors.title = e.titleTooLong;

  // ISO dates compare correctly as strings.
  if (input.endDate && input.endDate < input.startDate) errors.endDate = e.endBeforeStart;

  return errors;
}

export const hasErrors = (errors: object) => Object.keys(errors).length > 0;
