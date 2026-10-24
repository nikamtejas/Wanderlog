import type { Step } from '../../steps/types';
import { buildTripMapData, dayColor } from '../geojson';
import {
  buildStepPins,
  firstPhotoByStep,
  fitsPhotoPins,
  MAX_PHOTO_PINS,
  pinLabel,
  showPinLabels,
} from '../pins';

const step = (id: string, day: number, extra: Partial<Step> = {}): Step => ({
  id,
  tripId: 'trip',
  tripDayId: null,
  title: null,
  story: null,
  placeName: null,
  countryCode: 'PT',
  arrivedAt: new Date(2026, 4, day, 10).toISOString(),
  visibility: null,
  lat: 38.7,
  lng: -9.1,
  ...extra,
});

describe('firstPhotoByStep', () => {
  it('keeps the first photo of each step and skips loose or empty rows', () => {
    const covers = firstPhotoByStep([
      { id: 'm1', step_id: 'a', object_key: 'k1' },
      { id: 'm2', step_id: 'a', object_key: 'k2' },
      { id: 'm3', step_id: null, object_key: 'k3' },
      { id: 'm4', step_id: 'b', object_key: null },
      { id: 'm5', step_id: 'b', object_key: 'k5' },
    ]);
    expect(covers).toEqual({
      a: { id: 'm1', objectKey: 'k1' },
      b: { id: 'm5', objectKey: 'k5' },
    });
  });
});

describe('pinLabel', () => {
  it('prefers the title, then the place, then the number', () => {
    expect(pinLabel({ title: ' Sunset ', placeName: 'Belém' }, 2)).toBe('Sunset');
    expect(pinLabel({ title: '  ', placeName: 'Belém' }, 2)).toBe('Belém');
    expect(pinLabel({ title: null, placeName: null }, 2)).toBe('Step 2');
  });
});

describe('buildStepPins', () => {
  it('numbers pins in route order with day colors, names and covers', () => {
    const steps = [
      step('a', 1, { title: 'Lisbon' }),
      step('b', 1, { placeName: 'Belém', lng: -9.2 }),
      step('c', 2),
    ];
    const { points } = buildTripMapData(steps, '2026-05-01');
    const pins = buildStepPins(points, steps, { b: { id: 'm', objectKey: 'k' } });
    expect(
      pins.map((pin) => [pin.id, pin.number, pin.day, pin.label, pin.cover?.id ?? null]),
    ).toEqual([
      ['a', 1, 1, 'Lisbon', null],
      ['b', 2, 1, 'Belém', 'm'],
      ['c', 3, 2, 'Step 3', null],
    ]);
    expect(pins[2]?.color).toBe(dayColor(2));
    expect(pins[1]?.lngLat).toEqual([-9.2, 38.7]);
  });
});

describe('when pins and names show', () => {
  it('uses photo pins up to the limit', () => {
    expect(fitsPhotoPins(MAX_PHOTO_PINS)).toBe(true);
    expect(fitsPhotoPins(MAX_PHOTO_PINS + 1)).toBe(false);
  });

  it('shows names on small trips or when zoomed in', () => {
    expect(showPinLabels(4, 5)).toBe(true);
    expect(showPinLabels(4, 30)).toBe(false);
    expect(showPinLabels(10, 30)).toBe(true);
  });
});
