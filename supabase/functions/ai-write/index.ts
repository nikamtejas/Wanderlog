// ai-write: drafts captions, diary entries, blog posts and vlog texts from the caller's own trip.
// The app sends ids only; this function reads the trip as the caller (RLS), so nobody can send
// arbitrary content through our AI keys. Free users write with Groq, Premium users with Gemini.
// Each request uses one daily credit (public.claim_ai_credit); provider errors give it back.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.118.0';

import {
  buildPrompt,
  GEMINI_MODEL,
  geminiRequestBody,
  groqModelFor,
  groqRequestBody,
  isGroqJsonRejection,
  MAX_PHOTOS,
  parseAiRequest,
  parseDraft,
  providerFor,
  readGeminiText,
  readGroqText,
  type AiContext,
  type AiOutput,
  type AiRequest,
  type AiTier,
  type AiTone,
} from '../_shared/ai.ts';
import { json, serveJson } from '../_shared/http.ts';

const PROVIDER_TIMEOUT_MS = 45_000;

type Claim =
  | { ok: true; tier: AiTier; limit: number; remaining: number }
  | { ok: false; reason: 'user_limit' | 'busy'; tier: AiTier; limit: number };

type StepRow = {
  id: string;
  title: string | null;
  place_name: string | null;
  country_code: string | null;
  arrived_at: string;
  story: string | null;
};

const stepColumns = 'id, title, place_name, country_code, arrived_at, story';

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing Edge Function secret ${name}`);
  return value;
}

class NotFound extends Error {}

/** Everything the prompt needs, read as the caller. Only the trip owner can draft for a trip. */
async function loadContext(
  supabase: SupabaseClient,
  userId: string,
  request: AiRequest,
): Promise<{ context: Omit<AiContext, 'photoCount'>; stepIds: string[] }> {
  let tripId: string;
  let steps: StepRow[] = [];
  let diary: string | null = null;

  if (request.target.type === 'step') {
    const { data, error } = await supabase
      .from('steps')
      .select(`${stepColumns}, trip_id`)
      .eq('id', request.target.stepId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new NotFound();
    tripId = data.trip_id;
    steps = [data];
  } else {
    tripId = request.target.tripId;
  }

  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('title, description, start_date, end_date, owner_id')
    .eq('id', tripId)
    .maybeSingle();
  if (tripError) throw tripError;
  if (!trip || trip.owner_id !== userId) throw new NotFound();

  if (request.target.type === 'day') {
    const { data: day, error } = await supabase
      .from('trip_days')
      .select('id')
      .eq('trip_id', tripId)
      .eq('date', request.target.date)
      .maybeSingle();
    if (error) throw error;
    if (day) {
      const [stepsResult, diaryResult] = await Promise.all([
        supabase.from('steps').select(stepColumns).eq('trip_day_id', day.id).order('arrived_at'),
        supabase
          .from('diary_entries')
          .select('body')
          .eq('trip_day_id', day.id)
          .eq('author_id', userId)
          .maybeSingle(),
      ]);
      if (stepsResult.error) throw stepsResult.error;
      if (diaryResult.error) throw diaryResult.error;
      steps = stepsResult.data;
      // Photo markers ([[photo:<id>]] lines) are for the app, not for the writer.
      diary =
        diaryResult.data?.body
          .replace(/^\[\[photo:[0-9a-f-]{36}\]\]$/gim, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim() || null;
    }
  } else if (request.target.type === 'trip') {
    const { data, error } = await supabase
      .from('steps')
      .select(stepColumns)
      .eq('trip_id', tripId)
      .order('arrived_at')
      .limit(40);
    if (error) throw error;
    steps = data;
  }

  return {
    context: {
      tripTitle: trip.title,
      tripDescription: trip.description,
      startDate: trip.start_date,
      endDate: trip.end_date,
      steps: steps.map((s) => ({
        title: s.title,
        place: s.place_name,
        country: s.country_code,
        arrivedAt: s.arrived_at,
        story: s.story,
      })),
      diary,
    },
    stepIds: steps.map((s) => s.id),
  };
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Up to 3 of the steps' photos, small size (400px), as base64. Photos are optional: never fails. */
async function loadPhotos(supabase: SupabaseClient, stepIds: string[]): Promise<string[]> {
  if (stepIds.length === 0) return [];
  try {
    const { data, error } = await supabase
      .from('media')
      .select('bucket, object_key')
      .in('step_id', stepIds)
      .eq('kind', 'photo')
      .not('object_key', 'is', null)
      .order('taken_at', { ascending: true, nullsFirst: false })
      .limit(MAX_PHOTOS);
    if (error || !data?.length) return [];
    // Imported lazily: without R2 secrets (e.g. local setups) drafts still work, without photos.
    const { viewUrl } = await import('../_shared/r2.ts');
    const photos = await Promise.all(
      data.map(async (row) => {
        const url = await viewUrl(row.bucket, `${row.object_key}/sm.jpg`);
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        return response.ok ? toBase64(new Uint8Array(await response.arrayBuffer())) : null;
      }),
    );
    return photos.filter((photo): photo is string => photo !== null);
  } catch (error) {
    console.error('ai-write photos', error);
    return [];
  }
}

async function callProvider(
  tier: AiTier,
  prompt: { system: string; user: string },
  photos: string[],
  tone: AiTone,
  output: AiOutput,
): Promise<string | null> {
  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (providerFor(tier, !!geminiKey) === 'gemini') {
    const model = Deno.env.get('GEMINI_MODEL') || GEMINI_MODEL;
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey ?? '' },
        body: JSON.stringify(geminiRequestBody(prompt, photos, tone, output)),
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      },
    );
    if (!response.ok) throw new Error(`Gemini ${response.status}: ${await response.text()}`);
    return readGeminiText(await response.json());
  }

  const model = groqModelFor(photos.length > 0, {
    textModel: Deno.env.get('GROQ_MODEL'),
    visionModel: Deno.env.get('GROQ_VISION_MODEL'),
  });
  const ask = (jsonMode: boolean) =>
    fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env('GROQ_API_KEY')}`,
      },
      body: JSON.stringify(groqRequestBody({ model, prompt, photos, tone, output, jsonMode })),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });

  let response = await ask(true);
  if (!response.ok) {
    const detail = await response.text();
    // Strict JSON mode sometimes rejects a reply; parseDraft also reads plain text, so retry once.
    if (!isGroqJsonRejection(response.status, detail)) {
      throw new Error(`Groq ${response.status}: ${detail}`);
    }
    response = await ask(false);
    if (!response.ok) throw new Error(`Groq ${response.status}: ${await response.text()}`);
  }
  return readGroqText(await response.json());
}

/** Gives the credit back. Uses the service role: users may not refund themselves. */
async function refund(userId: string) {
  try {
    const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    });
    const { error } = await admin.rpc('refund_ai_credit', { p_user_id: userId });
    if (error) throw error;
  } catch (error) {
    console.error('ai-write refund', error);
  }
}

serveJson(async (body, { supabase, user }) => {
  const request = parseAiRequest(body);
  if (typeof request === 'string') return json({ error: request }, 400);

  const { data: claim, error: claimError } = await supabase.rpc('claim_ai_credit');
  if (claimError) throw claimError;
  const credit = claim as Claim;
  if (!credit.ok) {
    return json(
      { error: 'limit', reason: credit.reason, limit: credit.limit, tier: credit.tier },
      429,
    );
  }

  let draftText: string | null;
  let output: Awaited<ReturnType<typeof loadContext>>;
  try {
    output = await loadContext(supabase, user.id, request);
  } catch (error) {
    await refund(user.id);
    if (error instanceof NotFound) return json({ error: 'not_found' }, 404);
    throw error;
  }

  try {
    const photos = await loadPhotos(supabase, output.stepIds);
    const prompt = buildPrompt({ ...output.context, photoCount: photos.length }, request);
    draftText = await callProvider(credit.tier, prompt, photos, request.tone, request.output);
  } catch (error) {
    console.error('ai-write provider', error);
    await refund(user.id);
    return json({ error: 'ai_failed' }, 502);
  }

  const draft = draftText ? parseDraft(draftText, request.output) : null;
  if (!draft) {
    await refund(user.id);
    return json({ error: 'ai_failed' }, 502);
  }

  return json({ draft, remaining: credit.remaining, limit: credit.limit, tier: credit.tier });
});
