import type { Step } from '../../steps/types';
import { detectStops, MIN_STOP_MS, stopKey, suggestStops } from '../stops';
import type { Stop, TrackPoint } from '../types';

const T0 = Date.parse('2026-05-02T10:00:00Z');
const min = (n: number) => n * 60_000;

// Lisbon: Praça do Comércio, then Belém (~6 km west).
const COMERCIO = { lat: 38.7075, lng: -9.1364 };
const BELEM = { lat: 38.6916, lng: -9.2159 };

const point = (at: number, place: { lat: number; lng: number }, jitter = 0): TrackPoint => ({
  lat: place.lat + jitter,
  lng: place.lng + jitter,
  recordedAt: T0 + at,
  accuracy: 10,
  altitude: null,
});

const step = (arrivedAt: number, place: { lat: number; lng: number }): Step => ({
  ...place,
  id: `step-${arrivedAt}`,
  tripId: 'trip',
  tripDayId: null,
  title: null,
  story: null,
  placeName: null,
  countryCode: null,
  arrivedAt: new Date(T0 + arrivedAt).toISOString(),
  visibility: null,
});

describe('detectStops', () => {
  it('finds a stay of 30+ minutes with small GPS jitter', () => {
    const track = [
      point(0, COMERCIO),
      point(min(10), COMERCIO, 0.0005),
      point(min(25), COMERCIO, -0.0005),
      point(min(40), COMERCIO),
      point(min(45), BELEM),
    ];
    const [stop, ...rest] = detectStops(track, T0 + min(45));
    expect(rest).toHaveLength(0);
    expect(stop?.arrivedAt).toBe(T0);
    // The stay ends when the first point outside the radius arrives.
    expect(stop?.leftAt).toBe(T0 + min(45));
    expect(stop?.lat).toBeCloseTo(COMERCIO.lat, 3);
  });

  it('counts a single point followed by silence as a stay (distance filter)', () => {
    // The phone reports nothing while standing still, then the next point is far away.
    const stops = detectStops([point(0, COMERCIO), point(min(90), BELEM)], T0 + min(90));
    expect(stops).toHaveLength(1);
    expect(stops[0]?.leftAt).toBe(T0 + min(90));
  });

  it('ignores short stays', () => {
    const track = [point(0, COMERCIO), point(min(29), COMERCIO), point(min(29), BELEM)];
    expect(detectStops(track, T0 + min(29))).toEqual([]);
  });

  it('treats the last place as ongoing until "until" while tracking', () => {
    const track = [point(0, COMERCIO), point(min(5), BELEM)];
    expect(detectStops(track, T0 + min(5) + MIN_STOP_MS - 1)).toEqual([]);
    const stops = detectStops(track, T0 + min(5) + MIN_STOP_MS);
    expect(stops).toHaveLength(1);
    expect(stops[0]?.lat).toBeCloseTo(BELEM.lat, 3);
  });

  it('finds several stops in one track', () => {
    const track = [point(0, COMERCIO), point(min(60), BELEM), point(min(120), COMERCIO)];
    expect(detectStops(track, T0 + min(120))).toHaveLength(2);
  });

  it('returns nothing for an empty track', () => {
    expect(detectStops([], T0)).toEqual([]);
  });
});

describe('suggestStops', () => {
  const comercio: Stop = { ...COMERCIO, arrivedAt: T0, leftAt: T0 + min(60) };
  const belem: Stop = { ...BELEM, arrivedAt: T0 + min(90), leftAt: T0 + min(150) };

  it('suggests stops without a step, newest first', () => {
    expect(suggestStops([comercio, belem], [], new Set())).toEqual([belem, comercio]);
  });

  it('skips a stop that already has a nearby step around that time', () => {
    expect(suggestStops([comercio, belem], [step(min(5), COMERCIO)], new Set())).toEqual([belem]);
  });

  it('keeps a stop when the nearby step is from another day', () => {
    const lastWeek = step(-min(7 * 24 * 60), COMERCIO);
    expect(suggestStops([comercio], [lastWeek], new Set())).toEqual([comercio]);
  });

  it('skips dismissed stops', () => {
    expect(suggestStops([comercio, belem], [], new Set([stopKey(belem)]))).toEqual([comercio]);
  });
});
