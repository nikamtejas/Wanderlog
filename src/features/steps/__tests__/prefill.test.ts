import { toStepPrefill } from '../prefill';

describe('toStepPrefill', () => {
  const params = {
    lat: '38.7075',
    lng: '-9.1364',
    arrivedAt: '2026-05-02T10:00:00.000Z',
    placeName: 'Praça do Comércio',
    countryCode: 'PT',
  };

  it('builds a place and arrival time from route params', () => {
    const prefill = toStepPrefill(params);
    expect(prefill?.place).toMatchObject({
      name: 'Praça do Comércio',
      lat: 38.7075,
      lng: -9.1364,
      countryCode: 'PT',
    });
    expect(prefill?.arrivedAt.toISOString()).toBe('2026-05-02T10:00:00.000Z');
  });

  it('falls back to coordinates when the place has no name', () => {
    const prefill = toStepPrefill({ ...params, placeName: '', countryCode: '' });
    expect(prefill?.place.name).toBe('38.70750, -9.13640');
    expect(prefill?.place.countryCode).toBeNull();
  });

  it('returns nothing for a plain "add step"', () => {
    expect(toStepPrefill({})).toBeUndefined();
  });

  it('rejects broken or out-of-range values', () => {
    expect(toStepPrefill({ ...params, lat: 'abc' })).toBeUndefined();
    expect(toStepPrefill({ ...params, lat: '91' })).toBeUndefined();
    expect(toStepPrefill({ ...params, arrivedAt: 'yesterday' })).toBeUndefined();
  });
});
