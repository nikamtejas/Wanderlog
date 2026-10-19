// Pure rules for the ai-write function. No imports, so the app's Jest tests cover them too.

export const OUTPUTS = ['caption', 'diary', 'blog', 'vlog'] as const;
export const TONES = ['casual', 'poetic', 'informative', 'funny'] as const;

export type AiOutput = (typeof OUTPUTS)[number];
export type AiTone = (typeof TONES)[number];
export type AiTier = 'free' | 'premium';

export type AiTarget =
  | { type: 'step'; stepId: string }
  | { type: 'day'; tripId: string; date: string } // date: 'YYYY-MM-DD'
  | { type: 'trip'; tripId: string };

export type AiRequest = {
  target: AiTarget;
  output: AiOutput;
  tone: AiTone;
  /** What the user has typed so far (not saved yet). */
  notes: string;
  /** The phone's offset from UTC (e.g. 120 for Lisbon in summer), so times read as local. */
  utcOffsetMinutes: number;
};

export type Draft = { title: string | null; body: string; hashtags: string[] };

/** Most photos sent per request (Groq's vision model takes 3), always the small 400px size. */
export const MAX_PHOTOS = 3;
export const MAX_NOTES = 2000;
const MAX_STEPS_IN_PROMPT = 40;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

/** Validates the ai-write body; returns an error message or the parsed request. */
export function parseAiRequest(body: unknown): AiRequest | string {
  if (typeof body !== 'object' || body === null) return 'Body must be a JSON object';
  const {
    target,
    output,
    tone,
    notes = '',
    utcOffsetMinutes = 0,
  } = body as Record<string, unknown>;
  if (!isOneOf(OUTPUTS, output)) return `output must be one of ${OUTPUTS.join(', ')}`;
  if (!isOneOf(TONES, tone)) return `tone must be one of ${TONES.join(', ')}`;
  if (typeof notes !== 'string' || notes.length > MAX_NOTES) {
    return `notes must be text up to ${MAX_NOTES} characters`;
  }
  // Real offsets run from UTC−12 to UTC+14.
  if (
    typeof utcOffsetMinutes !== 'number' ||
    !Number.isInteger(utcOffsetMinutes) ||
    Math.abs(utcOffsetMinutes) > 14 * 60
  ) {
    return 'utcOffsetMinutes must be a whole number of minutes between -840 and 840';
  }
  if (typeof target !== 'object' || target === null) return 'target is required';
  const base = { output, tone, notes, utcOffsetMinutes };
  const t = target as Record<string, unknown>;
  if (t.type === 'step' && isUuid(t.stepId)) {
    return { target: { type: 'step', stepId: t.stepId }, ...base };
  }
  if (t.type === 'day' && isUuid(t.tripId) && typeof t.date === 'string' && DATE.test(t.date)) {
    return { target: { type: 'day', tripId: t.tripId, date: t.date }, ...base };
  }
  if (t.type === 'trip' && isUuid(t.tripId)) {
    return { target: { type: 'trip', tripId: t.tripId }, ...base };
  }
  return 'target must be a step, day or trip with valid ids';
}

/** What we tell the model about the trip. Only names and dates: never coordinates. */
export type AiContext = {
  tripTitle: string;
  tripDescription: string | null;
  startDate: string;
  endDate: string | null;
  steps: {
    title: string | null;
    place: string | null;
    country: string | null;
    arrivedAt: string;
    story: string | null;
  }[];
  diary: string | null;
  photoCount: number;
};

const outputSpecs: Record<AiOutput, string> = {
  caption:
    'An Instagram-style photo caption: 1 to 3 sentences, at most 300 characters. No title. Up to 5 hashtags.',
  diary:
    'A personal diary entry in the first person, 120 to 250 words, about this day. No title. No hashtags.',
  blog: 'A travel blog post with a short catchy title and 300 to 500 words in short paragraphs. Up to 5 hashtags.',
  vlog: 'A YouTube vlog title (at most 70 characters), a description of 80 to 150 words, and 8 to 12 hashtags.',
};

const toneSpecs: Record<AiTone, string> = {
  casual: 'relaxed and warm, like telling a friend',
  poetic: 'lyrical and evocative, with vivid imagery, but not over the top',
  informative: 'clear and useful, with practical details a fellow traveller would value',
  funny: 'light-hearted and witty, gently self-deprecating, never mean',
};

const line = (label: string, value: string | null | undefined) =>
  value && value.trim() ? `${label}: ${value.trim()}` : null;

/** '2026-10-14T09:30:00+00:00' at +120 → '2026-10-14 11:30'. The server runs in UTC. */
export function localTime(iso: string, utcOffsetMinutes: number): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso.slice(0, 16).replace('T', ' ');
  return new Date(ms + utcOffsetMinutes * 60_000).toISOString().slice(0, 16).replace('T', ' ');
}

/** The system and user messages for one request. Same text for every provider. */
export function buildPrompt(
  context: AiContext,
  request: AiRequest,
): { system: string; user: string } {
  const system = [
    'You help travellers write about their own trips for the Wanderlog travel journal app.',
    'Write in English. Only use facts from the details and photos given; never invent places, people or events.',
    'If details are thin, keep the text short and general rather than making things up.',
    'Do not mention exact addresses or coordinates.',
    'Reply with JSON only: {"title": string or null, "body": string, "hashtags": string[]}.',
    'Hashtags have no spaces and start with #.',
  ].join(' ');

  const steps = context.steps.slice(0, MAX_STEPS_IN_PROMPT).map((step, index) => {
    const name = [step.title, step.place, step.country].filter(Boolean).join(', ') || 'A stop';
    const story = step.story?.trim() ? ` — notes: ${step.story.trim()}` : '';
    return `${index + 1}. ${localTime(step.arrivedAt, request.utcOffsetMinutes)} ${name}${story}`;
  });

  const user = [
    `Write: ${outputSpecs[request.output]}`,
    `Tone: ${toneSpecs[request.tone]}.`,
    '',
    line('Trip', context.tripTitle),
    line('Trip description', context.tripDescription),
    line(
      'Dates',
      context.endDate ? `${context.startDate} to ${context.endDate}` : `from ${context.startDate}`,
    ),
    request.target.type === 'day' ? line('This day', request.target.date) : null,
    steps.length ? `Places:\n${steps.join('\n')}` : 'Places: none recorded yet.',
    line('Their diary so far', context.diary),
    line('Their own notes', request.notes),
    context.photoCount > 0 ? `${context.photoCount} photo(s) from this are attached.` : null,
  ]
    .filter((part) => part !== null)
    .join('\n');

  return { system, user };
}

const MAX_BODY = { caption: 600, diary: 4000, blog: 8000, vlog: 3000 } satisfies Record<
  AiOutput,
  number
>;

/** Reads the model's JSON (tolerating ```json fences or plain text) into a clean draft. */
export function parseDraft(text: string, output: AiOutput): Draft | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  let title: unknown = null;
  let body: unknown = cleaned;
  let hashtags: unknown = [];
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    ({ title = null, body, hashtags = [] } = parsed);
  } catch {
    // Not JSON: use the whole reply as the body.
  }
  if (typeof body !== 'string' || !body.trim()) return null;

  const tags = (Array.isArray(hashtags) ? hashtags : [])
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => `#${tag.replace(/^#+/, '').replace(/\s+/g, '')}`)
    .filter((tag) => tag.length > 1)
    .slice(0, output === 'vlog' ? 12 : 5);

  return {
    title:
      output === 'blog' || output === 'vlog'
        ? typeof title === 'string' && title.trim()
          ? title.trim().slice(0, 120)
          : null
        : null,
    body: body.trim().slice(0, MAX_BODY[output]),
    hashtags: output === 'diary' ? [] : tags,
  };
}

export type AiProvider = 'groq' | 'gemini';

/**
 * Which provider writes for which tier: Premium gets Gemini, everyone else Groq.
 * Without a Gemini key (e.g. before Premium launches) Premium falls back to Groq.
 */
export function providerFor(tier: AiTier, hasGeminiKey: boolean): AiProvider {
  return tier === 'premium' && hasGeminiKey ? 'gemini' : 'groq';
}

/** Groq defaults: only the vision model reads photos; the text model writes better prose. */
export const GROQ_VISION_MODEL = 'qwen/qwen3.8-27b';
export const GROQ_TEXT_MODEL = 'openai/gpt-oss-120b';
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

/**
 * The Groq model for a request. Text-only models reject images, so requests with photos
 * always use the vision model; GROQ_MODEL / GROQ_VISION_MODEL secrets override the defaults.
 */
export function groqModelFor(
  hasPhotos: boolean,
  env: { textModel?: string; visionModel?: string },
): string {
  return hasPhotos ? env.visionModel || GROQ_VISION_MODEL : env.textModel || GROQ_TEXT_MODEL;
}

const TEMPERATURE: Record<AiTone, number> = {
  casual: 0.8,
  poetic: 0.95,
  informative: 0.5,
  funny: 0.9,
};

/**
 * Reply budget per output type. Reasoning models (gpt-oss) spend part of it thinking,
 * so a blog needs much more room than a caption or the JSON gets cut off.
 */
export const MAX_REPLY_TOKENS: Record<AiOutput, number> = {
  caption: 1200,
  diary: 2500,
  blog: 5000,
  vlog: 2500,
};

/** gpt-oss models think before answering; writing needs little of that. */
const isReasoningModel = (model: string) => model.startsWith('openai/gpt-oss');

type GroqRequestOptions = {
  model: string;
  prompt: { system: string; user: string };
  photos: string[];
  tone: AiTone;
  output: AiOutput;
  /** Strict JSON mode. The retry after a rejected JSON reply turns it off. */
  jsonMode: boolean;
};

/** Groq's OpenAI-compatible chat request. Photos are base64 JPEG data URLs. */
export function groqRequestBody({
  model,
  prompt,
  photos,
  tone,
  output,
  jsonMode,
}: GroqRequestOptions) {
  const images = photos.slice(0, MAX_PHOTOS).map((base64) => ({
    type: 'image_url',
    image_url: { url: `data:image/jpeg;base64,${base64}` },
  }));
  return {
    model,
    temperature: TEMPERATURE[tone],
    max_completion_tokens: MAX_REPLY_TOKENS[output],
    ...(isReasoningModel(model) ? { reasoning_effort: 'low' } : {}),
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    messages: [
      { role: 'system', content: prompt.system },
      { role: 'user', content: [{ type: 'text', text: prompt.user }, ...images] },
    ],
  };
}

export function readGroqText(json: unknown): string | null {
  const content = (json as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]
    ?.message?.content;
  return typeof content === 'string' ? content : null;
}

/** Gemini generateContent request. */
export function geminiRequestBody(
  prompt: { system: string; user: string },
  photos: string[],
  tone: AiTone,
  output: AiOutput,
) {
  return {
    systemInstruction: { parts: [{ text: prompt.system }] },
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt.user },
          ...photos
            .slice(0, MAX_PHOTOS)
            .map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })),
        ],
      },
    ],
    generationConfig: {
      temperature: TEMPERATURE[tone],
      maxOutputTokens: MAX_REPLY_TOKENS[output],
      responseMimeType: 'application/json',
    },
  };
}

export function readGeminiText(json: unknown): string | null {
  const parts = (json as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] })
    ?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts.map((part) => (typeof part.text === 'string' ? part.text : '')).join('');
  return text || null;
}

/** Groq rejects replies that aren't valid JSON in strict mode; we then retry without it. */
export const isGroqJsonRejection = (status: number, body: string) =>
  status === 400 && body.includes('json_validate_failed');
