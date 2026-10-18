import { parseEwkbPoint, toEwkt } from '../geo';

describe('geo', () => {
  it('reads the EWKB hex PostgREST returns for a geography point', () => {
    // Alfama, Lisbon from the seed data: POINT(-9.1300 38.7114)
    const point = parseEwkbPoint('0101000020E6100000C3F5285C8F4222C0EC2FBB270F5B4340');
    expect(point.lng).toBeCloseTo(-9.13, 6);
    expect(point.lat).toBeCloseTo(38.7114, 6);
  });

  it('reads plain WKB without an SRID', () => {
    const point = parseEwkbPoint('0101000000C3F5285C8F4222C0EC2FBB270F5B4340');
    expect(point).toEqual({ lng: expect.closeTo(-9.13, 6), lat: expect.closeTo(38.7114, 6) });
  });

  it('rejects values that are not points', () => {
    expect(() => parseEwkbPoint('not hex')).toThrow();
    // A LINESTRING (type 2)
    expect(() => parseEwkbPoint('0102000020E6100000')).toThrow('not a point');
  });

  it('writes longitude before latitude', () => {
    expect(toEwkt({ lat: 38.7114, lng: -9.13 })).toBe('SRID=4326;POINT(-9.13 38.7114)');
  });
});
