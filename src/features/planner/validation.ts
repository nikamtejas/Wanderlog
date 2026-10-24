import { strings } from '@/lib/strings';

import { parseAmount } from '../expenses/money';

const e = strings.planner.errors;

export type StopErrors = Partial<Record<'place' | 'nights' | 'cost', string>>;

/** Empty → null; a whole number 0–365 → that number; anything else → NaN. */
export function parseNights(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return NaN;
  const value = Number(trimmed);
  return value <= 365 ? value : NaN;
}

/** Empty → null; "0" → 0; an amount → that amount; anything else → NaN. */
export function parseCost(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (/^0+([.,]0*)?$/.test(trimmed)) return 0;
  return parseAmount(trimmed) ?? NaN;
}

/** Like the database: a stop needs a place or a name; nights 0–365; a cost of 0 or more. */
export function validateStop(values: {
  place: unknown;
  title: string;
  nights: string;
  cost: string;
}): StopErrors {
  const errors: StopErrors = {};
  if (!values.place && !values.title.trim()) errors.place = e.placeOrTitle;
  if (Number.isNaN(parseNights(values.nights))) errors.nights = e.nights;
  if (Number.isNaN(parseCost(values.cost))) errors.cost = e.cost;
  return errors;
}
