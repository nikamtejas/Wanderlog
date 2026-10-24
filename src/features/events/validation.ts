import { strings } from '@/lib/strings';

import type { Place } from '../steps/types';
import { MAX_CAPACITY, MAX_EVENT_DAYS } from './rules';

const e = strings.events.errors;
const DAY_MS = 24 * 60 * 60 * 1000;

export type EventErrors = Partial<
  Record<'title' | 'place' | 'startsAt' | 'endsAt' | 'capacity', string>
>;

export type EventFormValues = {
  title: string;
  place: Place | null;
  startsAt: Date;
  endsAt: Date | null;
  /** What the host typed; empty means no limit. */
  capacity: string;
};

/** Empty → null (no limit); a whole number 1–1000 → that number; anything else → NaN. */
export function parseCapacity(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return NaN;
  const value = Number(trimmed);
  return value >= 1 && value <= MAX_CAPACITY ? value : NaN;
}

/**
 * Checks the form like the database will. A new event can't start in the past; an edit may
 * keep its original start (pass it as `originalStartsAt`).
 */
export function validateEvent(
  values: EventFormValues,
  now: Date = new Date(),
  originalStartsAt?: Date,
): EventErrors {
  const errors: EventErrors = {};
  const title = values.title.trim();
  if (!title) errors.title = e.titleRequired;
  else if (title.length > 120) errors.title = e.titleTooLong;

  if (!values.place) errors.place = e.placeRequired;

  const keepsStart = originalStartsAt?.getTime() === values.startsAt.getTime();
  if (!keepsStart && values.startsAt.getTime() <= now.getTime()) errors.startsAt = e.startInPast;

  if (values.endsAt) {
    const length = values.endsAt.getTime() - values.startsAt.getTime();
    if (length <= 0) errors.endsAt = e.endBeforeStart;
    else if (length > MAX_EVENT_DAYS * DAY_MS) errors.endsAt = e.tooLong(MAX_EVENT_DAYS);
  }

  if (Number.isNaN(parseCapacity(values.capacity)))
    errors.capacity = e.capacityInvalid(MAX_CAPACITY);
  return errors;
}
