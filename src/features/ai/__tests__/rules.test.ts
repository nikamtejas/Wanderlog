import {
  buildPrompt,
  geminiRequestBody,
  groqRequestBody,
  isGroqJsonRejection,
  localTime,
  parseAiRequest,
  GROQ_TEXT_MODEL,
  GROQ_VISION_MODEL,
  groqModelFor,
  parseDraft,
  providerFor,
  readGeminiText,
  readGroqText,
  type AiContext,
  type AiRequest,
} from '../../../../supabase/functions/_shared/ai';

const TRIP = '3b241101-e2bb-4255-8caf-4136c566a962';
const STEP = '8f14e45f-ceea-467a-9575-0f4e4c4a3f2b';

describe('parseAiRequest', () => {
  it('accepts step, day and trip targets', () => {
    expect(
      parseAiRequest({ target: { type: 'step', stepId: STEP }, output: 'caption', tone: 'funny' }),
    ).toEqual({
      target: { type: 'step', stepId: STEP },
      output: 'caption',
      tone: 'funny',
      notes: '',
      utcOffsetMinutes: 0,
    });
    expect(
      parseAiRequest({
        target: { type: 'day', tripId: TRIP, date: '2026-10-14' },
        output: 'diary',
        tone: 'poetic',
        notes: 'rainy',
      }),
    ).toMatchObject({ target: { type: 'day', date: '2026-10-14' }, notes: 'rainy' });
    expect(
      parseAiRequest({ target: { type: 'trip', tripId: TRIP }, output: 'vlog', tone: 'casual' }),
    ).toMatchObject({ target: { type: 'trip' } });
  });

  it.each([
    [null, 'Body must be a JSON object'],
    [{ target: { type: 'trip', tripId: TRIP }, output: 'poem', tone: 'casual' }, /output must be/],
    [{ target: { type: 'trip', tripId: TRIP }, output: 'blog', tone: 'angry' }, /tone must be/],
    [{ target: { type: 'trip', tripId: 'x' }, output: 'blog', tone: 'casual' }, /target must be/],
    [
      { target: { type: 'day', tripId: TRIP, date: '14/10' }, output: 'blog', tone: 'casual' },
      /target/,
    ],
    [
      {
        target: { type: 'trip', tripId: TRIP },
        output: 'blog',
        tone: 'casual',
        notes: 'x'.repeat(2001),
      },
      /notes/,
    ],
  ])('rejects %p', (body, message) => {
    const result = parseAiRequest(body);
    expect(typeof result).toBe('string');
    expect(result).toMatch(message);
  });
});

const context: AiContext = {
  tripTitle: 'Iberia by train',
  tripDescription: null,
  startDate: '2026-10-14',
  endDate: '2026-10-17',
  steps: [
    {
      title: 'Alfama',
      place: 'Lisbon',
      country: 'PT',
      arrivedAt: '2026-10-14T09:30:00+00:00',
      story: 'Tram 28',
    },
  ],
  diary: null,
  photoCount: 2,
};
const request: AiRequest = {
  target: { type: 'step', stepId: STEP },
  output: 'caption',
  tone: 'poetic',
  notes: '  pastéis!  ',
  utcOffsetMinutes: 60,
};

describe('local times', () => {
  it('shifts UTC times by the phone offset, across midnight too', () => {
    expect(localTime('2026-10-14T09:30:00+00:00', 120)).toBe('2026-10-14 11:30');
    expect(localTime('2026-10-14T23:30:00+00:00', 330)).toBe('2026-10-15 05:00'); // India
    expect(localTime('2026-10-14T02:00:00+00:00', -300)).toBe('2026-10-13 21:00'); // New York
  });

  it('accepts only real UTC offsets', () => {
    const body = { target: { type: 'trip', tripId: TRIP }, output: 'blog', tone: 'casual' };
    expect(parseAiRequest({ ...body, utcOffsetMinutes: 330 })).toMatchObject({
      utcOffsetMinutes: 330,
    });
    expect(parseAiRequest({ ...body, utcOffsetMinutes: 2000 })).toMatch(/utcOffsetMinutes/);
    expect(parseAiRequest({ ...body, utcOffsetMinutes: 1.5 })).toMatch(/utcOffsetMinutes/);
  });
});

describe('buildPrompt', () => {
  const prompt = buildPrompt(context, request);

  it('asks for JSON and forbids inventing facts', () => {
    expect(prompt.system).toContain('Reply with JSON only');
    expect(prompt.system).toContain('never invent');
  });

  it('includes the trip details, notes and photo count, but no coordinates', () => {
    expect(prompt.user).toContain('Instagram-style photo caption');
    expect(prompt.user).toContain('lyrical');
    expect(prompt.user).toContain('Trip: Iberia by train');
    // 09:30 UTC in Lisbon (+1) is 10:30 local.
    expect(prompt.user).toContain('2026-10-14 10:30 Alfama, Lisbon, PT — notes: Tram 28');
    expect(prompt.user).toContain('Their own notes: pastéis!');
    expect(prompt.user).toContain('2 photo(s)');
    expect(prompt.user).not.toMatch(/lat|lng|\d+\.\d{3,}/i);
    expect(prompt.user).not.toContain('Trip description');
  });

  it('says so when there are no places yet', () => {
    expect(buildPrompt({ ...context, steps: [], photoCount: 0 }, request).user).toContain(
      'Places: none recorded yet.',
    );
  });
});

describe('parseDraft', () => {
  it('reads JSON, cleans hashtags and drops titles where not wanted', () => {
    expect(
      parseDraft(
        '{"title":"Ignored","body":" Golden light over Alfama. ","hashtags":["lisbon","#travel","", "go pro"]}',
        'caption',
      ),
    ).toEqual({
      title: null,
      body: 'Golden light over Alfama.',
      hashtags: ['#lisbon', '#travel', '#gopro'],
    });
  });

  it('keeps the title for blog and vlog, and no hashtags for diaries', () => {
    expect(
      parseDraft('{"title":"Lisbon Days","body":"Text","hashtags":["a"]}', 'blog')?.title,
    ).toBe('Lisbon Days');
    expect(parseDraft('{"body":"Dear diary","hashtags":["a"]}', 'diary')?.hashtags).toEqual([]);
  });

  it('tolerates code fences and plain text', () => {
    expect(parseDraft('```json\n{"body":"Hi"}\n```', 'caption')?.body).toBe('Hi');
    expect(parseDraft('Just some text', 'diary')?.body).toBe('Just some text');
  });

  it('returns null for an empty answer and caps long ones', () => {
    expect(parseDraft('{"body":"  "}', 'caption')).toBeNull();
    expect(parseDraft(JSON.stringify({ body: 'x'.repeat(1000) }), 'caption')?.body).toHaveLength(
      600,
    );
  });
});

describe('providers', () => {
  const prompt = { system: 'S', user: 'U' };

  it('uses Groq for free users and Gemini for Premium', () => {
    expect(providerFor('free', true)).toBe('groq');
    expect(providerFor('premium', true)).toBe('gemini');
  });

  it('falls back to Groq for Premium while there is no Gemini key', () => {
    expect(providerFor('premium', false)).toBe('groq');
  });

  it('uses the vision model whenever photos are attached', () => {
    expect(groqModelFor(true, {})).toBe(GROQ_VISION_MODEL);
    expect(groqModelFor(false, {})).toBe(GROQ_TEXT_MODEL);
    // A text-only GROQ_MODEL never receives photos.
    expect(groqModelFor(true, { textModel: 'openai/gpt-oss-20b' })).toBe(GROQ_VISION_MODEL);
    expect(groqModelFor(false, { textModel: 'openai/gpt-oss-20b' })).toBe('openai/gpt-oss-20b');
    expect(groqModelFor(true, { visionModel: 'other/vision' })).toBe('other/vision');
    expect(groqModelFor(false, { textModel: '' })).toBe(GROQ_TEXT_MODEL);
  });

  it('builds a Groq request with at most 3 photos as data URLs', () => {
    const body = groqRequestBody({
      model: 'model-x',
      prompt,
      photos: ['a', 'b', 'c', 'd'],
      tone: 'informative',
      output: 'caption',
      jsonMode: true,
    });
    expect(body.model).toBe('model-x');
    expect(body.response_format).toEqual({ type: 'json_object' });
    const content = body.messages[1]?.content as { type: string; image_url?: { url: string } }[];
    expect(content.filter((part) => part.type === 'image_url')).toHaveLength(3);
    expect(content[1]?.image_url?.url).toBe('data:image/jpeg;base64,a');
  });

  it('gives long outputs more room and keeps reasoning models brief', () => {
    const base = { prompt, photos: [], tone: 'casual' as const, jsonMode: true };
    const blog = groqRequestBody({ ...base, model: 'openai/gpt-oss-20b', output: 'blog' });
    const caption = groqRequestBody({ ...base, model: 'qwen/qwen3.8-27b', output: 'caption' });
    expect(blog.max_completion_tokens).toBeGreaterThan(caption.max_completion_tokens);
    expect(blog).toMatchObject({ reasoning_effort: 'low' });
    expect(caption).not.toHaveProperty('reasoning_effort');
  });

  it('can retry without strict JSON mode after Groq rejects a reply', () => {
    const body = groqRequestBody({
      model: 'm',
      prompt,
      photos: [],
      tone: 'casual',
      output: 'blog',
      jsonMode: false,
    });
    expect(body).not.toHaveProperty('response_format');
    expect(isGroqJsonRejection(400, '{"error":{"code":"json_validate_failed"}}')).toBe(true);
    expect(isGroqJsonRejection(429, 'rate limit')).toBe(false);
  });

  it('builds a Gemini request with inline photos and JSON output', () => {
    const body = geminiRequestBody(prompt, ['a'], 'funny', 'blog');
    expect(body.systemInstruction.parts[0]?.text).toBe('S');
    expect(body.contents[0]?.parts[1]).toEqual({
      inlineData: { mimeType: 'image/jpeg', data: 'a' },
    });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
  });

  it('reads both providers’ replies', () => {
    expect(readGroqText({ choices: [{ message: { content: '{"body":"x"}' } }] })).toBe(
      '{"body":"x"}',
    );
    expect(readGroqText({})).toBeNull();
    expect(
      readGeminiText({
        candidates: [{ content: { parts: [{ text: '{"bo' }, { text: 'dy":1}' }] } }],
      }),
    ).toBe('{"body":1}');
    expect(readGeminiText({ candidates: [] })).toBeNull();
  });
});
