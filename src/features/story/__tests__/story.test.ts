import type { StoryStep } from '../types';
import { initialReplay, isEndCard, replayReducer } from '../replay';
import { formatKm, haversineKm, tripStats } from '../stats';

const step = (
  id: string,
  arrivedAt: string,
  countryCode: string | null,
  lat: number | null,
  lng: number | null,
): StoryStep => ({
  id,
  tripId: 't',
  tripDayId: null,
  title: id,
  story: null,
  placeName: null,
  countryCode,
  arrivedAt,
  lat,
  lng,
  visibility: null,
});

const lisbon = { lat: 38.7223, lng: -9.1393 };
const porto = { lat: 41.1579, lng: -8.6291 };

describe('haversineKm', () => {
  it('measures real distances', () => {
    expect(haversineKm(lisbon, porto)).toBeCloseTo(274, 0);
    expect(haversineKm(lisbon, lisbon)).toBe(0);
  });
});

describe('tripStats', () => {
  const steps = [
    step('porto', '2026-05-03T10:00:00', 'PT', porto.lat, porto.lng),
    step('lisbon', '2026-05-01T10:00:00', 'PT', lisbon.lat, lisbon.lng),
    step('hidden', '2026-05-02T10:00:00', 'PT', null, null),
    step('seville', '2026-05-05T10:00:00', 'ES', 37.3891, -5.9845),
  ];

  it('counts days, countries, places and km in travel order', () => {
    const stats = tripStats(
      { start_date: '2026-05-01', end_date: '2026-05-12' },
      steps,
      '2026-10-19',
    );
    expect(stats.days).toBe(12);
    expect(stats.countries).toBe(2);
    expect(stats.places).toBe(4);
    // Lisbon → Porto → Seville; the hidden place is skipped, not treated as 0,0.
    expect(stats.km).toBe(
      Math.round(haversineKm(lisbon, porto) + haversineKm(porto, { lat: 37.3891, lng: -5.9845 })),
    );
  });

  it('runs ongoing trips until today', () => {
    expect(tripStats({ start_date: '2026-10-10', end_date: null }, [], '2026-10-19').days).toBe(10);
  });

  it('handles a trip without steps', () => {
    expect(tripStats({ start_date: '2026-12-01', end_date: null }, [], '2026-10-19')).toEqual({
      days: 1,
      countries: 0,
      km: 0,
      places: 0,
    });
  });

  it('formats kilometres with separators', () => {
    expect(formatKm(1240)).toBe('1,240');
  });
});

describe('replayReducer', () => {
  it('starts playing on the first stop', () => {
    expect(initialReplay(3)).toEqual({ index: 0, playing: true, count: 3 });
    expect(initialReplay(0).playing).toBe(false);
  });

  it('moves forward and stops playing on the end card', () => {
    let state = initialReplay(2);
    state = replayReducer(state, { type: 'next' });
    expect(state).toMatchObject({ index: 1, playing: true });
    state = replayReducer(state, { type: 'next' });
    expect(isEndCard(state)).toBe(true);
    expect(state.playing).toBe(false);
    expect(replayReducer(state, { type: 'next' }).index).toBe(2);
  });

  it('goes back but not before the first stop', () => {
    expect(replayReducer(initialReplay(3), { type: 'previous' }).index).toBe(0);
    expect(replayReducer({ index: 2, playing: false, count: 3 }, { type: 'previous' }).index).toBe(
      1,
    );
  });

  it('toggles play/pause, and play on the end card starts over', () => {
    const paused = replayReducer(initialReplay(3), { type: 'toggle' });
    expect(paused.playing).toBe(false);
    expect(replayReducer(paused, { type: 'toggle' }).playing).toBe(true);
    expect(replayReducer({ index: 3, playing: false, count: 3 }, { type: 'toggle' })).toEqual({
      index: 0,
      playing: true,
      count: 3,
    });
  });

  it('jumps within bounds and restarts', () => {
    expect(replayReducer(initialReplay(3), { type: 'goTo', index: 9 }).index).toBe(3);
    expect(replayReducer({ index: 2, playing: false, count: 3 }, { type: 'restart' })).toEqual(
      initialReplay(3),
    );
  });
});
