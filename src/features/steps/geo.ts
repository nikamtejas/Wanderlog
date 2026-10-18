export type LatLng = { lat: number; lng: number };

/** Value to write into a `geography(Point, 4326)` column. Note the order: longitude first. */
export function toEwkt({ lat, lng }: LatLng): string {
  return `SRID=4326;POINT(${lng} ${lat})`;
}

/**
 * Reads a point from the hex EWKB that PostgREST returns for geography columns,
 * e.g. "0101000020E6100000…" (byte order, type with SRID flag, SRID, x, y).
 */
export function parseEwkbPoint(hex: string): LatLng {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) {
    throw new Error('Location is not hex-encoded EWKB');
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  const view = new DataView(bytes.buffer);
  const littleEndian = view.getUint8(0) === 1;
  const type = view.getUint32(1, littleEndian);
  const hasSrid = (type & 0x20000000) !== 0;
  if ((type & 0xff) !== 1) throw new Error('Location is not a point');

  const offset = hasSrid ? 9 : 5;
  if (bytes.length < offset + 16) throw new Error('Location is truncated');
  return {
    lng: view.getFloat64(offset, littleEndian),
    lat: view.getFloat64(offset + 8, littleEndian),
  };
}
