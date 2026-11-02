import type { Entitlement } from './types';

/** Same rule as private.is_premium(): no expiry (lifetime) or an expiry in the future. */
export function isPremiumActive(
  entitlement: Pick<Entitlement, 'expires_at'> | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!entitlement) return false;
  if (entitlement.expires_at === null) return true;
  return new Date(entitlement.expires_at).getTime() > now.getTime();
}

/**
 * How much cheaper yearly is than 12 months of monthly, in whole percent (rounded down, so we
 * never overstate it). null when yearly isn't cheaper or a price is missing.
 */
export function yearlySavingsPercent(monthlyPrice: number, yearlyPrice: number): number | null {
  if (!(monthlyPrice > 0) || !(yearlyPrice > 0)) return null;
  const percent = Math.floor((1 - yearlyPrice / (monthlyPrice * 12)) * 100);
  return percent > 0 ? percent : null;
}
