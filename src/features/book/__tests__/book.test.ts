import type { FeatureCollection } from 'geojson';

import type { Expense } from '../../expenses/types';
import type { MediaItem } from '../../media/types';
import type { StoryStep } from '../../story/types';
import { bookDates, bookFileName, bookHtml, escapeHtml, paragraphs } from '../html';
import { bookPhotoIds, buildBook, MAX_BOOK_PHOTOS, pickSpread, type BookInput } from '../layout';
import { project, routeBox, routeMapSvg } from '../routeMap';

// Local times (no Z), so steps land on the same calendar day in any time zone.
const step = (id: string, arrivedAt: string, extra: Partial<StoryStep> = {}): StoryStep => ({
  id,
  tripId: 't',
  tripDayId: null,
  title: null,
  story: null,
  placeName: `Place ${id}`,
  countryCode: 'PT',
  arrivedAt: new Date(arrivedAt).toISOString(),
  visibility: null,
  lat: 38.7,
  lng: -9.1,
  ...extra,
});

const photo = (id: string, extra: Partial<MediaItem> = {}): MediaItem => ({
  id,
  tripId: 't',
  stepId: null,
  ownerId: 'u',
  kind: 'photo',
  bucket: 'private',
  objectKey: `k/${id}`,
  mimeType: 'image/jpeg',
  width: 1200,
  height: 800,
  durationS: null,
  takenAt: null,
  caption: null,
  externalUrl: null,
  createdAt: '2026-05-01T00:00:00Z',
  ...extra,
});

const input = (extra: Partial<BookInput> = {}): BookInput => ({
  trip: {
    title: 'Lisbon to Porto',
    description: null,
    start_date: '2026-05-01',
    end_date: '2026-05-03',
  },
  steps: [
    step('s1', '2026-05-01T10:00', { title: 'Alfama', story: 'Tiles <everywhere>.' }),
    step('s2', '2026-05-01T15:00'),
    step('s3', '2026-05-03T09:00', { lat: 41.15, lng: -8.61 }),
  ],
  photos: [
    photo('p1', { stepId: 's1' }),
    photo('p2', { takenAt: new Date('2026-05-02T12:00').toISOString(), width: 800, height: 1200 }),
    photo('p3', { stepId: 's3', objectKey: null }),
  ],
  diary: { '2026-05-02': { body: 'Rest day.', updatedAt: null } },
  expenses: [],
  homeCurrency: 'EUR',
  today: '2026-06-01',
  ...extra,
});

const options = { photosPerDay: 4, includeDiary: true, includeExpenses: false };

describe('pickSpread', () => {
  it('takes evenly spaced items, first and last included', () => {
    expect(pickSpread([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([1, 4, 7]);
    expect(pickSpread([1, 2], 4)).toEqual([1, 2]);
    expect(pickSpread([1, 2, 3], 1)).toEqual([1]);
    expect(pickSpread([1, 2, 3], 0)).toEqual([]);
  });
});

describe('buildBook', () => {
  it('makes a day for every date with steps, photos or diary, numbering steps across the trip', () => {
    const book = buildBook(input(), options);
    expect(book.days.map((d) => [d.date, d.dayNumber])).toEqual([
      ['2026-05-01', 1],
      ['2026-05-02', 2],
      ['2026-05-03', 3],
    ]);
    expect(book.days[0]?.steps.map((s) => s.number)).toEqual([1, 2]);
    expect(book.days[2]?.steps.map((s) => s.number)).toEqual([3]);
    expect(book.days[1]?.diary).toBe('Rest day.');
  });

  it('puts photos on their step’s day, else the day they were taken, and skips unuploaded ones', () => {
    const book = buildBook(input(), options);
    expect(book.days[0]?.photos.map((p) => p.id)).toEqual(['p1']);
    expect(book.days[1]?.photos.map((p) => p.id)).toEqual(['p2']);
    expect(book.days[2]?.photos).toEqual([]);
    expect(book.cover?.id).toBe('p1');
    expect(bookPhotoIds(book)).toEqual(['p1', 'p2']);
  });

  it('leaves photos, diary and expenses out when asked', () => {
    const book = buildBook(input(), {
      photosPerDay: 0,
      includeDiary: false,
      includeExpenses: true,
    });
    expect(book.days.every((d) => d.photos.length === 0)).toBe(true);
    // The diary-only day disappears with the diary.
    expect(book.days.map((d) => d.date)).toEqual(['2026-05-01', '2026-05-03']);
    // No expenses at all: no summary page even when it's switched on.
    expect(book.expenses).toBeNull();
    // The cover still uses a photo.
    expect(book.cover?.id).toBe('p1');
  });

  it('caps the photos in one book', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      photo(`m${i}`, { takenAt: new Date(2026, 4, 1 + (i % 40), 12).toISOString() }),
    );
    const book = buildBook(input({ photos: many }), { ...options, photosPerDay: 6 });
    const total = book.days.reduce((sum, d) => sum + d.photos.length, 0);
    expect(total).toBe(MAX_BOOK_PHOTOS);
  });

  it('adds the expense summary in the home currency', () => {
    const expense = {
      id: 'x1',
      tripId: 't',
      tripDayId: null,
      stepId: 's1',
      payerId: 'me',
      amount: 12,
      currency: 'EUR',
      amountHome: 12,
      homeCurrency: 'EUR',
      fxRate: 1,
      category: 'food',
      note: null,
      spentAt: new Date('2026-05-01T13:00').toISOString(),
      createdAt: '',
      updatedAt: '',
      visibility: 'private',
      splitMethod: null,
    } as unknown as Expense;
    const book = buildBook(input({ expenses: [expense] }), { ...options, includeExpenses: true });
    expect(book.expenses?.total).toBe(12);
    expect(book.expenses?.perCategory[0]?.key).toBe('food');
  });

  it('only routes through places the reader may see', () => {
    const book = buildBook(
      input({
        steps: [
          step('a', '2026-05-01T10:00'),
          step('b', '2026-05-01T11:00', { lat: null, lng: null }),
        ],
      }),
      options,
    );
    expect(book.route).toHaveLength(1);
  });
});

describe('routeMap', () => {
  const lisbon = { lat: 38.72, lng: -9.14 };
  const porto = { lat: 41.15, lng: -8.61 };
  const world: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { iso: 'PT' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-9.5, 37],
              [-6.2, 37],
              [-6.2, 42.1],
              [-9.5, 42.1],
              [-9.5, 37],
            ],
          ],
        },
      },
      {
        type: 'Feature',
        properties: { iso: 'JP' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [130, 31],
              [141, 31],
              [141, 45],
              [130, 45],
              [130, 31],
            ],
          ],
        },
      },
    ],
  };
  const colors = {
    land: '#FFFFFF',
    visited: '#E3EFE7',
    border: '#E5DFD3',
    route: '#2F6B4F',
    dot: '#FFFFFF',
  };

  it('fits the route with padding and keeps every stop inside the image', () => {
    const box = routeBox([lisbon, porto], 1000, 700);
    for (const point of [lisbon, porto]) {
      const { x, y } = project(point, box, 1000, 700);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1000);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(700);
    }
    // Lisbon is south of Porto, so lower on the page.
    expect(project(lisbon, box, 1000, 700).y).toBeGreaterThan(project(porto, box, 1000, 700).y);
  });

  it('shows a one-place trip with its surroundings', () => {
    const box = routeBox([lisbon], 1000, 700);
    expect(box.north - box.south).toBeGreaterThan(0.5);
  });

  it('draws nearby countries (visited ones tinted), the line and the stops', () => {
    const svg = routeMapSvg([lisbon, porto], world, ['pt'], colors)!;
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('fill="#E3EFE7"');
    // Japan is far outside the box.
    expect(svg.match(/<path d="M/g)).toHaveLength(2);
    expect(svg.match(/<circle/g)).toHaveLength(4);
    expect(routeMapSvg([], world, [], colors)).toBeNull();
  });
});

describe('html', () => {
  it('escapes text and keeps paragraphs', () => {
    expect(escapeHtml(`<b>"Tom" & 'Jo'</b>`)).toBe(
      '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;',
    );
    expect(paragraphs('One\nline\n\nTwo')).toBe('<p>One<br/>line</p><p>Two</p>');
  });

  it('formats the dates and the file name', () => {
    expect(bookDates('2026-05-01', '2026-05-03')).toBe('May 1, 2026 – May 3, 2026');
    expect(bookDates('2026-05-01', null)).toBe('May 1, 2026 · ongoing');
    expect(bookFileName('Lisbon → Porto!')).toBe('lisbon-porto.pdf');
    expect(bookFileName('🌍')).toBe('travel-book.pdf');
  });

  it('builds the cover, a section per day and leaves out photos that did not load', () => {
    const book = buildBook(input(), options);
    const html = bookHtml(book, { p1: 'data:image/jpeg;base64,AAA' }, '<svg></svg>');
    expect(html).toContain('<h1>Lisbon to Porto</h1>');
    expect(html.match(/<section class="day">/g)).toHaveLength(3);
    expect(html).toContain('Tiles &lt;everywhere&gt;.');
    expect(html).toContain('<img src="data:image/jpeg;base64,AAA"');
    // p2 had no image data, so no empty frame for it.
    expect(html.match(/<figure/g)).toHaveLength(1);
    expect(html).toContain('The route');
    expect(html).not.toContain('What it cost');
  });
});
