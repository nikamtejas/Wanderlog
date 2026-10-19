import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { strings } from '@/lib/strings';
import { supabase } from '@/lib/supabase';

import type {
  AiOutput,
  AiTarget,
  AiTier,
  AiTone,
  Draft,
} from '../../../supabase/functions/_shared/ai';
import { stepKeys } from '../steps/api';
import { tripKeys } from '../trips/api';

export type { AiOutput, AiTarget, AiTone, Draft };

export type AiResult = { draft: Draft; remaining: number; limit: number; tier: AiTier };

/** A friendly, translatable reason the draft couldn't be written. */
export class AiError extends Error {}

type ErrorBody = { error?: string; reason?: string; limit?: number };

export function aiErrorMessage(status: number, body: ErrorBody): string {
  const e = strings.ai.errors;
  if (status === 429 && body.reason === 'busy') return e.busy;
  if (status === 429) return e.userLimit(body.limit ?? 5);
  if (status === 404) return e.notFound;
  return e.failed;
}

/** Calls the ai-write Edge Function. Throws AiError with a message to show. */
export function useAiDraft() {
  return useMutation({
    mutationFn: async (input: {
      target: AiTarget;
      output: AiOutput;
      tone: AiTone;
      notes: string;
    }): Promise<AiResult> => {
      const { data, error } = await supabase.functions.invoke<AiResult>('ai-write', {
        // The server runs in UTC; this lets the AI talk about local times ("at 10:30").
        body: { ...input, utcOffsetMinutes: -new Date().getTimezoneOffset() },
      });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const response = error.context as Response;
          const body = (await response.json().catch(() => ({}))) as ErrorBody;
          throw new AiError(aiErrorMessage(response.status, body));
        }
        throw new AiError(strings.common.networkError);
      }
      if (!data) throw new AiError(strings.ai.errors.failed);
      return data;
    },
  });
}

/** The text that goes into a field: title, body and hashtags as one block. */
export function draftToText(draft: Draft): string {
  return [draft.title, draft.body, draft.hashtags.join(' ')]
    .filter((part) => part && part.trim())
    .join('\n\n');
}

/**
 * Saves only a step's story. (useUpdateStep rewrites the whole step; a story change
 * shouldn't touch its place, time or privacy.)
 */
export function useSaveStepStory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ stepId, story }: { stepId: string; tripId: string; story: string }) => {
      const { error } = await supabase
        .from('steps')
        .update({ story: story.trim() || null })
        .eq('id', stepId);
      if (error) throw error;
    },
    onSuccess: (_data, { stepId, tripId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: stepKeys.byTrip(tripId) }),
        queryClient.invalidateQueries({ queryKey: stepKeys.detail(stepId) }),
      ]),
  });
}

/** Saves only a trip's description, leaving its visibility (incl. followers/selected) alone. */
export function useSaveTripDescription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tripId, description }: { tripId: string; description: string }) => {
      const { error } = await supabase
        .from('trips')
        .update({ description: description.trim() || null })
        .eq('id', tripId);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: tripKeys.all }),
  });
}
