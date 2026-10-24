import { eventsGeoJSON, presetWindow, toggleKind } from '../discover';

// Local dates, so the presets read the same in any time zone the tests run in.
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const local = (iso: string | undefined) => (iso ? new Date(iso) : undefined);

describe('presetWindow', () => {
  const wednesday = at(2026, 5, 6, 15);

  it('has no window for any time', () => {
    expect(presetWindow('any', wednesday)).toEqual({});
  });

  it('runs to midnight tonight for today', () => {
    expect(local(presetWindow('today', wednesday).to)).toEqual(at(2026, 5, 7, 0));
  });

  it('is the coming Saturday and Sunday on a weekday', () => {
    const window = presetWindow('weekend', wednesday);
    expect(local(window.from)).toEqual(at(2026, 5, 9, 0));
    expect(local(window.to)).toEqual(at(2026, 5, 11, 0));
  });

  it('starts now when it is already the weekend', () => {
    const saturday = presetWindow('weekend', at(2026, 5, 9));
    expect(saturday.from).toBeUndefined();
    expect(local(saturday.to)).toEqual(at(2026, 5, 11, 0));
    const sunday = presetWindow('weekend', at(2026, 5, 10));
    expect(sunday.from).toBeUndefined();
    expect(local(sunday.to)).toEqual(at(2026, 5, 11, 0));
  });

  it('covers the next 7 and 30 days', () => {
    expect(local(presetWindow('week', wednesday).to)).toEqual(at(2026, 5, 13, 0));
    expect(local(presetWindow('month', wednesday).to)).toEqual(at(2026, 6, 5, 0));
  });
});

describe('toggleKind', () => {
  it('adds and removes a kind', () => {
    expect(toggleKind([], 'hike')).toEqual(['hike']);
    expect(toggleKind(['hike', 'tour'], 'hike')).toEqual(['tour']);
  });
});

describe('eventsGeoJSON', () => {
  it('puts each event at its discovery point (longitude first)', () => {
    const collection = eventsGeoJSON([
      { id: 'e1', kind: 'hike', mapLocation: { lat: 38.7, lng: -9.1 }, myStatus: 'going' },
      { id: 'e2', kind: 'tour', mapLocation: { lat: 41.1, lng: -8.6 }, myStatus: null },
    ]);
    expect(collection.features).toHaveLength(2);
    expect(collection.features[0]).toEqual({
      type: 'Feature',
      id: 'e1',
      geometry: { type: 'Point', coordinates: [-9.1, 38.7] },
      properties: { id: 'e1', kind: 'hike', going: true },
    });
    expect(collection.features[1]?.properties.going).toBe(false);
  });
});
