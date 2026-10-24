import type { ExpenseSummary } from '../expenses/totals';
import type { TripStats } from '../story/stats';

/** What goes in the book; the traveller picks these before printing. */
export type BookOptions = {
  /** Photos per day: 0 leaves photos out (the cover still uses one). */
  photosPerDay: number;
  includeDiary: boolean;
  includeExpenses: boolean;
};

export type BookPhoto = { id: string; caption: string | null; landscape: boolean };

export type BookStep = {
  id: string;
  /** 1…n across the whole trip, like the timeline. */
  number: number;
  title: string | null;
  placeName: string | null;
  story: string | null;
  arrivedAt: string;
};

export type BookDay = {
  date: string; // 'YYYY-MM-DD'
  dayNumber: number;
  steps: BookStep[];
  diary: string | null;
  photos: BookPhoto[];
};

export type Book = {
  title: string;
  description: string | null;
  startDate: string;
  endDate: string | null;
  stats: TripStats;
  cover: BookPhoto | null;
  /** The route in order, only places the reader may see. */
  route: { lat: number; lng: number }[];
  countryCodes: string[];
  days: BookDay[];
  expenses: ExpenseSummary | null;
};
