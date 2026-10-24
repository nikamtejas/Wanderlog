import {
  escapeHtml,
  expenseTotals,
  groupSharedTrip,
  isShareToken,
  mappableSteps,
  parseSharedTrip,
  publicPhotoUrl,
  renderPreviewHtml,
  shareLinkUrl,
  shareMeta,
  shareStats,
} from '../logic';
import type { SharedExpense } from '../types';

const doc = {
  trip: {
    id: 't1',
    title: 'Alps & <Lakes>',
    description: 'Two weeks of hiking.',
    start_date: '2026-05-01',
    end_date: '2026-05-14',
  },
  owner: { username: 'ana', display_name: 'Ana', avatar_url: null },
  days: [{ id: 'd1', day_number: 1, date: '2026-05-01', title: 'Arrival' }],
  steps: [
    {
      id: 's2',
      trip_day_id: null,
      title: 'Lake',
      story: null,
      arrived_at: '2026-05-02T12:00:00',
      place_name: 'Annecy',
      country_code: 'FR',
      lat: 45.9,
      lng: 6.1,
    },
    {
      id: 's1',
      trip_day_id: 'd1',
      title: 'Station',
      story: 'We made it.',
      arrived_at: '2026-05-01T12:00:00',
      place_name: 'Geneva',
      country_code: 'CH',
      lat: 46.2,
      lng: 6.14,
    },
    {
      id: 's3',
      trip_day_id: null,
      title: 'Hut',
      story: null,
      arrived_at: '2026-05-02T18:00:00',
      place_name: null,
      country_code: null,
      lat: null,
      lng: null,
    },
    { id: 'broken' },
  ],
  photos: [
    { id: 'p1', step_id: 's1', object_key: 'u/t/p1', width: 1200, height: 800, caption: null },
    { id: 'p2', step_id: 's2', object_key: 'u/t/p2', width: null, height: null, caption: 'Blue' },
    { id: 'no-key', step_id: 's2' },
  ],
  expenses: null,
};

describe('parseSharedTrip', () => {
  it('reads the document and skips broken rows', () => {
    const trip = parseSharedTrip(doc)!;
    expect(trip.trip.title).toBe('Alps & <Lakes>');
    expect(trip.steps.map((s) => s.id)).toEqual(['s2', 's1', 's3']);
    expect(trip.photos.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(trip.expenses).toBeNull();
    expect(trip.days).toEqual([{ id: 'd1', dayNumber: 1, date: '2026-05-01', title: 'Arrival' }]);
  });

  it('returns null for a link that shows nothing', () => {
    expect(parseSharedTrip(null)).toBeNull();
    expect(parseSharedTrip({ trip: { id: 't' } })).toBeNull();
  });

  it('keeps expenses when the owner shares them', () => {
    const trip = parseSharedTrip({
      ...doc,
      expenses: [
        {
          id: 'e1',
          category: 'food',
          amount: 12,
          currency: 'CHF',
          amount_home: 12.5,
          home_currency: 'EUR',
          note: null,
          spent_at: '2026-05-01T12:00:00Z',
        },
        { id: 'bad' },
      ],
    })!;
    expect(trip.expenses).toHaveLength(1);
  });
});

describe('groupSharedTrip', () => {
  it('groups steps by day in order, with photos and day titles', () => {
    const days = groupSharedTrip(parseSharedTrip(doc)!);
    expect(days.map((d) => [d.dayNumber, d.title, d.steps.map((s) => s.id)])).toEqual([
      [1, 'Arrival', ['s1']],
      [2, null, ['s2', 's3']],
    ]);
    expect(days[1]!.steps[0]!.photos.map((p) => p.id)).toEqual(['p2']);
  });
});

describe('mappableSteps and shareStats', () => {
  it('leaves hidden places off the map but counts them as steps', () => {
    const trip = parseSharedTrip(doc)!;
    expect(mappableSteps(trip).map((s) => s.id)).toEqual(['s2', 's1']);
    expect(shareStats(trip)).toEqual({ days: 2, steps: 3, countries: 2, photos: 2 });
  });
});

describe('expenseTotals', () => {
  const expense = (patch: Partial<SharedExpense>): SharedExpense => ({
    id: 'e',
    category: 'food',
    amount: 10,
    currency: 'EUR',
    amountHome: 10,
    homeCurrency: 'EUR',
    note: null,
    spentAt: '2026-05-01T00:00:00Z',
    ...patch,
  });

  it('sums per home currency, without double counting or guessing conversions', () => {
    expect(
      expenseTotals([
        expense({ amountHome: 10.1 }),
        expense({ amountHome: 20.2 }),
        expense({ homeCurrency: 'INR', currency: 'INR', amount: 500, amountHome: null }),
        expense({ currency: 'USD', amountHome: null }),
      ]),
    ).toEqual([
      ['INR', 500],
      ['EUR', 30.3],
    ]);
  });
});

describe('links', () => {
  it('builds share and photo URLs', () => {
    expect(shareLinkUrl('https://wanderlog.expo.app/', 'ab12')).toBe(
      'https://wanderlog.expo.app/s/ab12',
    );
    expect(publicPhotoUrl('https://cdn.example/', 'u/t/my photo', 'sm.jpg')).toBe(
      'https://cdn.example/u/t/my%20photo/sm.jpg',
    );
  });

  it('accepts only database-shaped tokens', () => {
    expect(isShareToken('0123456789abcdef01234567')).toBe(true);
    expect(isShareToken('../etc/passwd')).toBe(false);
    expect(isShareToken('0123456789ABCDEF01234567')).toBe(false);
  });
});

describe('link previews', () => {
  const trip = parseSharedTrip(doc)!;

  it('describes the trip and uses the cover photo', () => {
    const meta = shareMeta(trip, 'https://x.app/share/t', 'https://cdn.example');
    expect(meta.title).toBe('Alps & <Lakes> · Wanderlog');
    expect(meta.description).toContain('Ana’s trip');
    expect(meta.description).toContain('3 steps in 2 countries');
    expect(meta.imageUrl).toBe('https://cdn.example/u/t/p1/lg.jpg');
  });

  it('falls back when the link shows nothing or there is no photo host', () => {
    expect(shareMeta(null, 'https://x.app/share/t', undefined).imageUrl).toBeNull();
    expect(shareMeta(trip, 'https://x.app/share/t', undefined).imageUrl).toBeNull();
  });

  it('escapes everything that goes into the HTML', () => {
    const html = renderPreviewHtml(
      shareMeta(trip, 'https://x.app/share/"t"', 'https://cdn.example'),
    );
    expect(html).toContain('Alps &amp; &lt;Lakes&gt;');
    expect(html).not.toContain('<Lakes>');
    expect(html).toContain('https://x.app/share/&quot;t&quot;');
    expect(html).toContain('og:image');
    expect(escapeHtml(`<a href="x">'`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;');
  });
});
