import { strings } from '@/lib/strings';

import { formatDate, toISODate } from '../trips/dates';
import type { StepInput } from './types';

const e = strings.steps.errors;

export type StepErrors = Partial<Record<'place' | 'title' | 'story' | 'arrivedAt', string>>;

type TripDates = { startDate: string; endDate: string | null };

export function validateStep(
  input: Omit<StepInput, 'place'> & { place: StepInput['place'] | null },
  trip: TripDates,
): StepErrors {
  const errors: StepErrors = {};

  if (!input.place) errors.place = e.placeRequired;
  if (input.title.trim().length > 120) errors.title = e.titleTooLong;
  if (input.story.length > 20000) errors.story = e.storyTooLong;

  const date = toISODate(input.arrivedAt);
  if (date < trip.startDate) errors.arrivedAt = e.beforeTrip(formatDate(trip.startDate));
  else if (trip.endDate && date > trip.endDate)
    errors.arrivedAt = e.afterTrip(formatDate(trip.endDate));

  return errors;
}
