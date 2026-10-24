import { bucketBounds, bucketCounts, bucketGeoJSON } from '../logic';

const item = (
  id: string,
  location: { lat: number; lng: number } | null,
  doneAt: string | null = null,
) => ({
  id,
  location,
  doneAt,
});

describe('bucketCounts', () => {
  it('counts what is still to do and what is done', () => {
    expect(bucketCounts([item('a', null), item('b', null, '2026-01-01'), item('c', null)])).toEqual(
      {
        toDo: 2,
        done: 1,
      },
    );
  });
});

describe('bucketGeoJSON', () => {
  it('maps only items with a place, longitude first, marking done ones', () => {
    const collection = bucketGeoJSON([
      item('a', { lat: 69.65, lng: 18.95 }, '2026-01-01'),
      item('b', null),
    ]);
    expect(collection.features).toEqual([
      {
        type: 'Feature',
        id: 'a',
        geometry: { type: 'Point', coordinates: [18.95, 69.65] },
        properties: { id: 'a', done: true },
      },
    ]);
  });
});

describe('bucketBounds', () => {
  it('fits all places, pads a single one, and is null without places', () => {
    expect(
      bucketBounds([
        item('a', { lat: 69.65, lng: 18.95 }),
        item('b', { lat: -49.33, lng: -72.88 }),
      ]),
    ).toEqual([-72.88, -49.33, 18.95, 69.65]);
    expect(bucketBounds([item('a', { lat: 10, lng: 20 })])).toEqual([17, 7, 23, 13]);
    expect(bucketBounds([item('a', null)])).toBeNull();
  });
});
