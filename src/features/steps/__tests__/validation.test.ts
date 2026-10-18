import { strings } from '@/lib/strings';

import { validateStep } from '../validation';

const e = strings.steps.errors;
const place = { name: 'Porto', lat: 41.14, lng: -8.61, countryCode: 'PT' };
const base = { tripId: 't', place, title: '', story: '', visibility: null };
const trip = { startDate: '2026-05-01', endDate: '2026-05-03' };

describe('validateStep', () => {
  it('accepts a step inside the trip dates', () => {
    expect(validateStep({ ...base, arrivedAt: new Date(2026, 4, 2, 12) }, trip)).toEqual({});
  });

  it('requires a place', () => {
    expect(validateStep({ ...base, place: null, arrivedAt: new Date(2026, 4, 2) }, trip)).toEqual({
      place: e.placeRequired,
    });
  });

  it('rejects arrivals before the start or after the end, by local date', () => {
    expect(
      validateStep({ ...base, arrivedAt: new Date(2026, 3, 30, 23, 59) }, trip).arrivedAt,
    ).toBe(e.beforeTrip('May 1, 2026'));
    expect(validateStep({ ...base, arrivedAt: new Date(2026, 4, 3, 23, 59) }, trip)).toEqual({});
    expect(validateStep({ ...base, arrivedAt: new Date(2026, 4, 4, 0, 1) }, trip).arrivedAt).toBe(
      e.afterTrip('May 3, 2026'),
    );
  });

  it('allows any later date while the trip is ongoing', () => {
    expect(
      validateStep({ ...base, arrivedAt: new Date(2027, 0, 1) }, { ...trip, endDate: null }),
    ).toEqual({});
  });
});
