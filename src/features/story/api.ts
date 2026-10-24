import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import { toExpense } from '../expenses/api';
import type { Expense } from '../expenses/types';
import type { MediaItem } from '../media/types';
import { stepKeys } from '../steps/api';
import { parseEwkbPoint } from '../steps/geo';
import type { StoryStep } from './types';

// Everything here reads the shared_* views: my own rows exactly, other people's only as
// their privacy settings allow (visibility, delayed sharing, hidden zones, blurred places).

const STEP_LIMIT = 1000;
const MEDIA_LIMIT = 200;
const EXPENSE_LIMIT = 5000;

export const storyKeys = {
  all: ['story'] as const,
  // Under the trip's steps key, so step edits refresh the story too.
  steps: (tripId: string) => [...stepKeys.byTrip(tripId), 'story'] as const,
  media: (tripId: string) => [...storyKeys.all, 'media', tripId] as const,
  expenses: (tripId: string) => [...storyKeys.all, 'expenses', tripId] as const,
};

export function useStorySteps(tripId: string) {
  return useQuery({
    queryKey: storyKeys.steps(tripId),
    queryFn: async (): Promise<StoryStep[]> => {
      const { data, error } = await supabase
        .from('shared_steps')
        .select(
          'id, trip_id, trip_day_id, title, story, location, place_name, country_code, arrived_at',
        )
        .eq('trip_id', tripId)
        .order('arrived_at', { ascending: true })
        .limit(STEP_LIMIT);
      if (error) throw error;
      return data.map((row) => ({
        ...(row.location ? parseEwkbPoint(row.location as string) : { lat: null, lng: null }),
        id: row.id ?? '',
        tripId: row.trip_id ?? tripId,
        tripDayId: row.trip_day_id,
        title: row.title,
        story: row.story,
        placeName: row.place_name,
        countryCode: row.country_code,
        arrivedAt: row.arrived_at ?? '',
        visibility: null,
      }));
    },
  });
}

export function useStoryMedia(tripId: string) {
  return useQuery({
    queryKey: storyKeys.media(tripId),
    queryFn: async (): Promise<MediaItem[]> => {
      const { data, error } = await supabase
        .from('shared_media')
        .select('*')
        .eq('trip_id', tripId)
        .eq('kind', 'photo')
        .not('object_key', 'is', null)
        .order('taken_at', { ascending: true, nullsFirst: false })
        .limit(MEDIA_LIMIT);
      if (error) throw error;
      return data.map((row) => ({
        id: row.id ?? '',
        tripId: row.trip_id ?? tripId,
        stepId: row.step_id,
        ownerId: row.owner_id ?? '',
        kind: 'photo',
        bucket: row.bucket ?? 'private',
        objectKey: row.object_key,
        mimeType: row.mime_type,
        width: row.width,
        height: row.height,
        durationS: row.duration_s,
        takenAt: row.taken_at,
        caption: row.caption,
        externalUrl: row.external_url,
        createdAt: row.created_at ?? '',
      }));
    },
  });
}

/** Expenses the traveller shared (all of them when it's my trip). */
export function useStoryExpenses(tripId: string) {
  return useQuery({
    queryKey: storyKeys.expenses(tripId),
    queryFn: async (): Promise<Expense[]> => {
      const { data, error } = await supabase
        .from('shared_expenses')
        .select('*')
        .eq('trip_id', tripId)
        .order('spent_at', { ascending: true })
        .limit(EXPENSE_LIMIT);
      if (error) throw error;
      return data.map((row) =>
        toExpense({
          id: row.id ?? '',
          trip_id: row.trip_id ?? tripId,
          trip_day_id: row.trip_day_id,
          step_id: row.step_id,
          payer_id: row.payer_id ?? '',
          amount: row.amount ?? 0,
          currency: row.currency ?? '',
          amount_home: row.amount_home,
          home_currency: row.home_currency ?? '',
          // shared_expenses has no fx_rate; summaries only use amount_home.
          fx_rate: row.amount_home === null ? null : 1,
          category: row.category ?? 'other',
          note: row.note,
          spent_at: row.spent_at ?? '',
          created_at: row.created_at ?? '',
          updated_at: row.created_at ?? '',
          visibility: row.visibility ?? 'private',
          split_method: row.split_method,
        }),
      );
    },
  });
}
