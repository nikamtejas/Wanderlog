import type { ExpenseCategory } from '../expenses/types';

/** The owner's live link for one trip. */
export type ShareLink = {
  id: string;
  tripId: string;
  token: string;
  showExpenses: boolean;
  createdAt: string;
};

export type SharedStep = {
  id: string;
  tripDayId: string | null;
  title: string | null;
  story: string | null;
  arrivedAt: string;
  placeName: string | null;
  countryCode: string | null;
  /** null when the traveller hides where this was. */
  lat: number | null;
  lng: number | null;
};

export type SharedPhoto = {
  id: string;
  stepId: string | null;
  objectKey: string;
  width: number | null;
  height: number | null;
  caption: string | null;
};

export type SharedExpense = {
  id: string;
  category: ExpenseCategory;
  amount: number;
  currency: string;
  amountHome: number | null;
  homeCurrency: string;
  note: string | null;
  spentAt: string;
};

/** What share_trip returns: a stranger's view of the trip. */
export type SharedTrip = {
  trip: {
    id: string;
    title: string;
    description: string | null;
    startDate: string;
    endDate: string | null;
  };
  owner: { username: string | null; displayName: string | null; avatarUrl: string | null };
  days: { id: string; dayNumber: number; date: string; title: string | null }[];
  steps: SharedStep[];
  photos: SharedPhoto[];
  /** null when the owner keeps expenses off the link. */
  expenses: SharedExpense[] | null;
};

/** Open Graph / link preview fields. */
export type ShareMeta = {
  title: string;
  description: string;
  imageUrl: string | null;
  url: string;
};
