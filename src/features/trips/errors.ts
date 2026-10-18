import { strings } from '@/lib/strings';

/** The parts of a Supabase/PostgREST error we rely on. */
export type DbErrorLike = { code?: string; message?: string };

/** Friendly, translatable message for a failed trip or step request. Never shows raw server text. */
export function dbErrorMessage(error: DbErrorLike): string {
  // check_violation from the day-numbering trigger: a day would land before Day 1.
  if (error.code === '23514') return strings.trips.errors.startAfterSteps;
  if (error.message === 'Network request failed' || error.message?.includes('Failed to fetch')) {
    return strings.common.networkError;
  }
  return strings.common.somethingWentWrong;
}
