import type { Database } from '@/types/database';

export type TripRow = Database['public']['Tables']['trips']['Row'];
export type Visibility = Database['public']['Enums']['visibility'];

/**
 * Visibility levels the app offers in V1. 'followers' and 'selected' exist in the
 * database but behave like 'private' until follows (T-3.1) and privacy (T-2.2) ship.
 */
export type TripVisibility = Extract<Visibility, 'private' | 'public'>;
export const tripVisibilities: readonly TripVisibility[] = ['private', 'public'];

export type Trip = TripRow & { stepCount: number };

export type TripInput = {
  title: string;
  description: string;
  startDate: string; // 'YYYY-MM-DD'
  endDate: string | null; // null while travelling
  visibility: TripVisibility;
};
